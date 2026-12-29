from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import OffboardingCase as Case, OffboardingChecklistItem as Item
from .Onboarding import access_view, can, need

CHECKLIST = [("itAssets", "Laptop and assets returned", "IT"), ("access", "Email and system access revoked", "IT"),
             ("knowledge", "Knowledge transfer completed", "Manager"), ("finance", "Dues and loans cleared", "Finance"),
             ("documents", "ID card and documents collected", "HR"), ("exitInterview", "Exit interview done", "HR")]
FIELDS = {"empId": "emp_id", "name": "name", "email": "email", "phone": "phone", "designation": "designation",
          "department": "department", "manager": "manager", "joinedOn": "joined_on", "resignedOn": "resigned_on",
          "lastWorkingDay": "last_working_day", "exitType": "exit_type", "reason": "reason", "fnfAmount": "fnf_amount",
          "fnfStatus": "fnf_status", "rating": "rating", "rehire": "rehire", "feedback": "feedback"}
DATES = {"joinedOn", "resignedOn", "lastWorkingDay"}
DATED_EXITS = {"Resignation": "Resignation date", "Termination": "Termination date"}


def serialize(c):
    data = {k: getattr(c, f) for k, f in FIELDS.items()}
    data.update({k: data[k].isoformat() if data[k] else "" for k in DATES})
    return {**data, "id": c.id, "fnfAmount": float(c.fnf_amount),
            "relievedOn": c.relieved_on.isoformat() if c.relieved_on else "",
            "checklist": {x.item.key: x.is_done for x in c.clearances.select_related("item")},
            "letters": {"relieving": c.relieving_letter_issued, "experience": c.experience_letter_issued}}


def apply(c, d, me):
    for k, f in FIELDS.items():
        if k not in d or (d[k] == "" and k in ("name", "empId", "lastWorkingDay")):
            continue
        value = d[k]
        if k in DATES:
            value = timezone.datetime.strptime(value, "%Y-%m-%d").date() if value else None
        if k == "fnfAmount":
            value = str(value or 0)
        setattr(c, f, value)
    if "letters" in d:
        c.relieving_letter_issued = bool(d["letters"].get("relieving"))
        c.experience_letter_issued = bool(d["letters"].get("experience"))
    adding = c._state.adding
    if c.exit_type not in DATED_EXITS:
        c.resigned_on = None
    elif (adding or "resignedOn" in d) and not c.resigned_on:
        raise ValidationError(f"{DATED_EXITS[c.exit_type]} is required.")
    if (adding or "reason" in d) and not (c.reason or "").strip():
        raise ValidationError("Reason for leaving is required.")
    if adding and not c.last_working_day:
        raise ValidationError("Last working day is required.")
    if ({"lastWorkingDay", "joinedOn"} & set(d)) and c.joined_on and c.last_working_day and c.last_working_day < c.joined_on:
        raise ValidationError("Last working day cannot be before the joining date.")
    c.save()
    if "checklist" in d:
        for row in c.clearances.select_related("item"):
            done = bool(d["checklist"].get(row.item.key))
            if done != row.is_done:
                row.is_done, row.done_by = done, me if done else None
                row.save()
    if "relievedOn" in d:
        if not d["relievedOn"]:
            c.reopen()
        else:
            day = timezone.datetime.strptime(d["relievedOn"], "%Y-%m-%d").date()
            if not c.relieved_on and (c.clearances.filter(is_done=False).exists() or c.fnf_status != "Paid"):
                raise ValidationError("Complete clearance and mark F&F as Paid first.")
            c.mark_relieved(day)


def changes(c, d):
    """Only the values that differ from what is saved."""
    now, out = serialize(c), {}
    for k, v in d.items():
        if k not in now:
            continue
        same = float(v or 0) == now[k] if k == "fnfAmount" else v == now[k]
        if not same:
            out[k] = v
    return out


def key_for(field, value):
    if field == "relievedOn":
        return "offboarding.relieve" if value else "offboarding.reopen"
    if field in ("fnfAmount", "fnfStatus"):
        return "offboarding.settlement.update"
    return "offboarding.update"


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@access_view("offboarding")
def cases(request, me):
    org = me.organization_id
    for i, (key, label, owner) in enumerate(CHECKLIST):
        Item.objects.get_or_create(organization_id=org, key=key, defaults={"label": label, "owner": owner, "order": i})
    if request.method == "POST":
        need(me, "offboarding.create")
        data = {k: v for k, v in request.data.items() if k in FIELDS}
        if not can(me, "offboarding.settlement.update"):
            data.pop("fnfAmount", None)
            data.pop("fnfStatus", None)
        c = Case(organization_id=org, created_by=me)
        apply(c, data, me)
        return Response(serialize(c), status=201)
    return Response([serialize(c) for c in Case.objects.filter(organization_id=org, is_delete=False)])


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
@access_view("offboarding")
def case_detail(request, me, pk):
    c = Case.objects.select_for_update().get(pk=pk, organization_id=me.organization_id, is_delete=False)
    if request.method == "DELETE":
        need(me, "offboarding.delete")
        c.is_delete = True
        c.save()
        return Response(status=204)
    data = changes(c, request.data)
    for field, value in data.items():
        need(me, key_for(field, value))
    apply(c, data, me)
    return Response(serialize(c))