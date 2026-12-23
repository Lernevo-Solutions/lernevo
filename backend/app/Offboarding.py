from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import OffboardingCase as Case, OffboardingChecklistItem as Item
from .Onboarding import hr_view

CHECKLIST = [("itAssets", "Laptop and assets returned", "IT"), ("access", "Email and system access revoked", "IT"),
             ("knowledge", "Knowledge transfer completed", "Manager"), ("finance", "Dues and loans cleared", "Finance"),
             ("documents", "ID card and documents collected", "HR"), ("exitInterview", "Exit interview done", "HR")]
FIELDS = {"empId": "emp_id", "name": "name", "email": "email", "phone": "phone", "designation": "designation",
          "department": "department", "manager": "manager", "joinedOn": "joined_on", "resignedOn": "resigned_on",
          "lastWorkingDay": "last_working_day", "exitType": "exit_type", "reason": "reason", "fnfAmount": "fnf_amount",
          "fnfStatus": "fnf_status", "rating": "rating", "rehire": "rehire", "feedback": "feedback"}
DATES = {"joinedOn", "resignedOn", "lastWorkingDay"}


def serialize(c):
    data = {k: getattr(c, f) for k, f in FIELDS.items()}
    data.update({k: data[k].isoformat() if data[k] else "" for k in DATES})
    return {**data, "id": c.id, "fnfAmount": float(c.fnf_amount),
            "relievedOn": c.relieved_on.isoformat() if c.relieved_on else "",
            "checklist": {x.item.key: x.is_done for x in c.clearances.select_related("item")},
            "letters": {"relieving": c.relieving_letter_issued, "experience": c.experience_letter_issued}}


def apply(c, d, me):
    for k, f in FIELDS.items():
        if k not in d or (d[k] == "" and k in ("name", "empId", "resignedOn", "lastWorkingDay")):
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


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@hr_view
def cases(request, me):
    org = me.organization_id
    for i, (key, label, owner) in enumerate(CHECKLIST):
        Item.objects.get_or_create(organization_id=org, key=key, defaults={"label": label, "owner": owner, "order": i})
    if request.method == "POST":
        c = Case(organization_id=org, created_by=me)
        apply(c, {k: v for k, v in request.data.items() if k in FIELDS}, me)
        return Response(serialize(c), status=201)
    return Response([serialize(c) for c in Case.objects.filter(organization_id=org, is_delete=False)])


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
@hr_view
def case_detail(request, me, pk):
    c = Case.objects.select_for_update().get(pk=pk, organization_id=me.organization_id, is_delete=False)
    if request.method == "DELETE":
        c.is_delete = True
        c.save()
        return Response(status=204)
    apply(c, request.data, me)
    return Response(serialize(c))