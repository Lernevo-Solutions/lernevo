from datetime import date, datetime
from decimal import Decimal
from functools import wraps

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (Holiday, HolidayAssignment as Assignment, HolidaySet, Organization, PermissionPolicy,
                     PermissionRequest as Permission, Team, User)
from .GoalsReview import name_of
from .Onboarding import HR_ROLES
from .Payslip import can
from .permission import effective_permissions

OPEN = ["Pending", "Approved"]


# Super Admin-ku organization illa: ?org=<id> (illana first active org) use pannum.
def _fail(message, code=400):
    return Response({"detail": message}, status=code)


def org_safe(view):
    @wraps(view)
    def wrapper(request):
        me = (User.objects.select_related("auth_user", "role", "team")
              .filter(auth_user=request.user, is_delete=False).first())
        if not me:
            return _fail("User profile not found.", 403)
        me.is_super = request.user.is_superuser or bool(me.role and me.role.name == "SUPER_ADMIN")
        me.org_choices = []
        if me.is_super:
            orgs = Organization.objects.filter(is_delete=False, is_active=True).order_by("name", "id")
            me.org_choices = [{"id": o.pk, "name": o.name} for o in orgs]
            ids = [o["id"] for o in me.org_choices]
            if not ids:
                return _fail("Create an organization first.")
            wanted = request.query_params.get("org", "")
            # memory-la mattum; me.save() panna koodadhu
            me.organization_id = next((i for i in ids if str(i) == wanted), ids[0])
            me.team = None
        elif not me.organization_id:
            return _fail("Your account has no organization.")
        try:
            return view(request, me, None)
        except PermissionError:
            return _fail("You do not have permission to do this.", 403)
        except ObjectDoesNotExist:
            return _fail("Record not found.", 404)
        except ValidationError as exc:
            return _fail(exc.messages[0])
        except (KeyError, ValueError, ArithmeticError):
            return _fail("Invalid or missing data.")
    return wrapper


def leave_rights(me):
    if me.is_super:  # ella rights-um; own leave request mattum illa
        names = ["set_create", "set_update", "set_assign", "set_delete", "holidays",
                 "approve", "reject", "remarks", "limit", "orgWide"]
        return {**{n: True for n in names}, "create": False, "update": False, "cancel": False}
    keys = effective_permissions(me)

    def allow(name, default):  # keys None = permission set pannaadha user: pazhaya rule
        return default if keys is None else f"leave.{name}" in keys

    holidays = can(me, "leave.holidays") if keys is None else False
    rights = {f"set_{a}": allow(f"holiday_sets.{a}", holidays) for a in ("create", "update", "assign", "delete")}
    rights["holidays"] = any(rights.values())
    for name in ("create", "update", "cancel", "approve", "reject", "remarks"):
        rights[name] = allow(name, True)
    rights["limit"] = allow("limit", can(me, "leave.limit") if keys is None else False)
    # organization full-aa paarka / decide panna mudiyuma
    rights["orgWide"] = can(me, "leave.approve") if keys is None else (rights["approve"] or rights["reject"])
    return rights


def day(value):
    if not value:
        raise ValidationError("Select a date.")
    return datetime.strptime(value, "%Y-%m-%d").date()


def clock(value):
    if not value:
        raise ValidationError("Select the start and end time.")
    return datetime.strptime(value[:5], "%H:%M").time()


def status_of(a, today):
    return "Upcoming" if a.valid_from > today else "Expired" if a.valid_until < today else "Active"


def limit_of(org):
    p = PermissionPolicy.objects.filter(organization_id=org).first()
    return float(p.monthly_limit_hours) if p else 12.0


def month_hours(user_id, when, statuses, skip=None):
    rows = Permission.objects.filter(employee_id=user_id, is_delete=False, status__in=statuses,
                                     permission_date__year=when.year, permission_date__month=when.month)
    return float(sum(x.duration_hours for x in rows.exclude(pk=skip)))


def can_decide(r, me, is_hr):
    lead = r.employee.team.lead_id if r.employee.team else None
    return r.employee_id != me.pk and (is_hr or lead == me.pk)


def holiday_data(me, is_hr):
    org, today = me.organization_id, timezone.localdate()
    assignments = Assignment.objects.filter(holiday_set__organization_id=org, is_delete=False).select_related(
        "holiday_set", "team", "employee__auth_user").prefetch_related("holidays").order_by("-id")
    if not is_hr:  # employees see only what is assigned to them
        mine = Q(employee=me) | (Q(team_id=me.team_id) if me.team_id else Q(pk__in=[]))
        assignments = assignments.filter(mine)
    assignments = list(assignments)

    allowed = {}
    for a in assignments:
        chosen = {h.pk for h in a.holidays.all()}
        qs = Holiday.objects.filter(holiday_set=a.holiday_set, is_delete=False,
                                    date__range=(a.valid_from, a.valid_until))
        ids = set(qs.values_list("pk", flat=True))
        allowed.setdefault(a.holiday_set_id, set()).update(ids & chosen if chosen else ids)

    sets = HolidaySet.objects.filter(organization_id=org, is_delete=False).order_by("-year", "name")
    if not is_hr:
        sets = sets.filter(pk__in=allowed)
    out_sets = [{
        "id": s.pk, "name": s.name, "description": s.description, "country": s.country,
        "region": s.region, "year": s.year,
        "holidays": [{"id": h.pk, "date": h.date, "name": h.name, "scope": h.scope, "type": h.holiday_type}
                     for h in s.holidays.filter(is_delete=False).order_by("date")
                     if is_hr or h.pk in allowed.get(s.pk, set())],
    } for s in sets]

    out_assignments = [{
        "id": a.pk, "setId": a.holiday_set_id, "type": a.assignment_type,
        "to": a.team.name if a.team else name_of(a.employee),
        "from": a.valid_from, "until": a.valid_until, "status": status_of(a, today), "note": a.note,
        "holidays": len(a.holidays.all()) or a.holiday_set.holidays.filter(is_delete=False).count(),
        "entireSet": not a.holidays.all(), "assigned": a.assigned_at,
    } for a in assignments]
    return out_sets, out_assignments


def permission_data(me, rights):
    org, is_hr = me.organization_id, rights["orgWide"]
    rows = Permission.objects.filter(employee__organization_id=org, is_delete=False).select_related(
        "employee__auth_user", "employee__team", "approver__auth_user").order_by("-permission_date", "-id")
    if not is_hr:
        rows = rows.filter(Q(employee=me) | Q(employee__team__lead=me, employee__team__is_delete=False))

    out = []
    for r in rows:
        u, team = r.employee, r.employee.team
        available = ""
        if team:
            members = User.objects.filter(team=team, is_delete=False, is_active=True).count()
            away = Permission.objects.filter(employee__team=team, permission_date=r.permission_date,
                                             status="Approved", is_delete=False).values("employee").distinct().count()
            available = f"{members - away} of {members} members have no approved permission that day"
        out.append({
            "id": r.pk, "name": name_of(u), "code": u.user_code, "team": team.name if team else "No team",
            "department": u.department or "—", "date": r.permission_date,
            "start": r.start_time.strftime("%H:%M"), "end": r.end_time.strftime("%H:%M"),
            "duration": float(r.duration_hours), "reason": r.reason, "details": r.additional_details,
            "status": r.status, "approver": name_of(r.approver) if r.approver else "",
            "comment": r.manager_comment, "applied": r.applied_at,
            "used": month_hours(u.pk, r.permission_date, ["Approved"]), "teamAvailable": available,
            "mine": u.pk == me.pk, "canDecide": (rights["approve"] or rights["reject"]) and can_decide(r, me, is_hr),
        })
    return out


def state(me, is_hr):
    org = me.organization_id
    rights = leave_rights(me)
    sets, assignments = holiday_data(me, rights["holidays"])
    data = {
        "isHr": is_hr, "can": rights, "limit": limit_of(org), "sets": sets, "assignments": assignments,
        "isApprover": rights["orgWide"] or Team.objects.filter(organization_id=org, lead=me, is_delete=False).exists(),
        "requests": permission_data(me, rights),
        "reasons": [value for value, _ in Permission.Reason.choices],
        "teams": [], "employees": [],
    }
    if rights["holidays"]:
        data["teams"] = [{"id": str(t.pk), "name": t.name} for t in
                         Team.objects.filter(organization_id=org, is_delete=False).order_by("name")]
        data["employees"] = [{"id": str(u.pk), "name": f"{name_of(u)} ({u.user_code})"} for u in User.objects.filter(
            organization_id=org, is_delete=False, is_active=True).select_related("auth_user")]
    return data


def apply_permission(me, d):
    r = Permission(employee=me)
    if d.get("id"):
        r = Permission.objects.get(pk=d["id"], employee=me, is_delete=False,
                                   status__in=["Pending", "Changes Requested"])
    when, start, end = day(d.get("date")), clock(d.get("start")), clock(d.get("end"))
    if end <= start:
        raise ValidationError("End time must be later than start time.")
    clash = Permission.objects.filter(employee=me, permission_date=when, is_delete=False, status__in=OPEN,
                                      start_time__lt=end, end_time__gt=start).exclude(pk=r.pk)
    if clash.exists():
        raise ValidationError("You already have a request for this time.")
    hours = ((end.hour * 60 + end.minute) - (start.hour * 60 + start.minute)) / 60
    used, limit = month_hours(me.pk, when, OPEN, r.pk), limit_of(me.organization_id)
    if used + hours > limit + 0.001:
        raise ValidationError(f"Monthly limit is {limit:g} hours. Already requested: {used:.2f}.")
    r.permission_date, r.start_time, r.end_time = when, start, end
    r.reason, r.additional_details = d.get("reason", ""), d.get("details", "").strip()
    r.status, r.approver, r.reviewed_at = "Pending", None, None
    r.save()


def act(me, is_hr, d):
    org, action = me.organization_id, d.get("action")
    rights = leave_rights(me)

    if action == "apply":
        if not rights["update" if d.get("id") else "create"]:
            raise PermissionError
        return apply_permission(me, d)
    if action == "cancel":
        if not rights["cancel"]:
            raise PermissionError
        r = Permission.objects.get(pk=d["id"], employee=me, is_delete=False,
                                   status__in=["Pending", "Changes Requested"])
        r.is_delete = True
        return r.save()
    if action == "decide":
        r = Permission.objects.get(pk=d["id"], employee__organization_id=org, is_delete=False)
        if d.get("status") == "Approved":
            allowed = rights["approve"]
        elif d.get("status") == "Rejected":
            allowed = rights["reject"]
        else:
            allowed = rights["approve"] or rights["reject"]
        if not allowed or not can_decide(r, me, rights["orgWide"]):
            raise PermissionError
        if r.status != "Pending" or d.get("status") not in ("Approved", "Rejected", "Changes Requested"):
            raise ValidationError("This request is not waiting for a decision.")
        r.status, r.approver, r.reviewed_at = d["status"], me, timezone.now()
        r.manager_comment = d.get("comment", "").strip() if rights["remarks"] else ""
        return r.save()

    needed = {
        "set_limit": "limit",
        "save_set": "set_update" if d.get("id") else "set_create",
        "delete_set": "set_delete",
        "save_holiday": "set_update",
        "delete_holiday": "set_update",
        "assign": "set_assign",
        "remove_assignment": "set_assign",
    }.get(action)
    if not needed:
        raise ValidationError("Unknown action.")
    if not rights[needed]:
        raise PermissionError
    sets = HolidaySet.objects.filter(organization_id=org, is_delete=False)

    if action == "set_limit":
        hours = Decimal(str(d.get("limit") or 0))
        if not 0 < hours <= 200:
            raise ValidationError("Enter a monthly limit between 1 and 200 hours.")
        PermissionPolicy.objects.update_or_create(organization_id=org, defaults={"monthly_limit_hours": hours})
    elif action == "save_set":
        s = sets.get(pk=d["id"]) if d.get("id") else HolidaySet(organization_id=org, created_by=me)
        for field in ("name", "description", "country", "region"):
            setattr(s, field, str(d.get(field, "")).strip())
        s.year = int(d.get("year") or timezone.localdate().year)
        if s.pk and s.holidays.filter(is_delete=False).exclude(date__year=s.year).exists():
            raise ValidationError("This set has holidays from another year. Create a new set instead.")
        s.full_clean()
        s.save()
    elif action == "delete_set":
        s = sets.get(pk=d["id"])
        s.assignments.update(is_delete=True)
        s.holidays.update(is_delete=True)
        s.is_delete = True
        s.save()
    elif action == "save_holiday":
        s = sets.get(pk=d["setId"])
        h = s.holidays.get(pk=d["id"], is_delete=False) if d.get("id") else Holiday(holiday_set=s)
        h.name, h.date = str(d.get("name", "")).strip(), day(d.get("date"))
        h.scope, h.holiday_type = str(d.get("scope", "")).strip(), d.get("type") or "National"
        if h.date.year != s.year:
            raise ValidationError(f"Pick a date in {s.year}.")
        h.full_clean()
        h.save()
    elif action == "delete_holiday":
        h = Holiday.objects.get(pk=d["id"], holiday_set__in=sets)
        h.is_delete = True
        h.save()
        for a in h.multi_assignments.filter(is_delete=False):
            a.holidays.remove(h)
            if not a.holidays.exists():  # empty selection would mean "entire set"
                Assignment.objects.filter(pk=a.pk).update(is_delete=True)
    elif action == "assign":
        s = sets.get(pk=d["setId"])
        a = Assignment(holiday_set=s, assignment_type=d.get("type"), assigned_by=me,
                       valid_from=day(d.get("from")), valid_until=day(d.get("until")),
                       note=d.get("note", "").strip())
        if a.assignment_type == "Team":
            a.team = Team.objects.get(pk=d.get("target"), organization_id=org, is_delete=False)
        else:
            a.employee = User.objects.get(pk=d.get("target"), organization_id=org, is_delete=False)
        if Assignment.objects.filter(holiday_set=s, team=a.team, employee=a.employee, is_delete=False,
                                     valid_from__lte=a.valid_until, valid_until__gte=a.valid_from).exists():
            raise ValidationError("Already assigned for these dates. Remove the old assignment first.")
        chosen = list(s.holidays.filter(is_delete=False, pk__in=d.get("holidayIds") or []))
        if not d.get("entireSet") and not chosen:
            raise ValidationError("Select at least one holiday.")
        if not s.holidays.filter(is_delete=False).exists():
            raise ValidationError("Add holidays to this set first.")
        a.status = status_of(a, timezone.localdate())
        a.save()
        if not d.get("entireSet"):
            a.holidays.set(chosen)
    elif action == "remove_assignment":
        Assignment.objects.filter(pk=d["id"], holiday_set__organization_id=org).update(is_delete=True)
    else:
        raise ValidationError("Unknown action.")


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@org_safe
def leave_permission(request, me, _manager):
    is_hr = me.is_super or bool(me.role and me.role.name in HR_ROLES)
    if request.method == "POST":
        with transaction.atomic():
            act(me, is_hr, request.data)
    return Response({**state(me, is_hr), "orgs": me.org_choices, "orgId": me.organization_id})