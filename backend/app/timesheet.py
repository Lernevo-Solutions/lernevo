# app/timesheet.py  -  Timesheet APIs (DRF)
from datetime import date, datetime, timedelta, time
from decimal import Decimal, InvalidOperation
from functools import wraps
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import NotFound, ParseError, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import can, is_managed, require, sees_all
from .models import (Holiday, HolidayAssignment, HolidaySet, LeaveRequest, OrganizationUIConfig,
                     Shift, Team, TeamManager, Timesheet, User)

ADMIN_ROLES = {"ADMIN", "SUPER_ADMIN", "HR_MANAGER", "MANAGER"}


# ---------------- shared helpers (scheduler.py also uses these) ----------------
def endpoint(methods):
    """api_view + token auth + clean 400 for model validation errors."""
    def deco(fn):
        @wraps(fn)
        def inner(request, *args, **kwargs):
            try:
                with transaction.atomic():
                    return fn(request, *args, **kwargs)
            except ValidationError as e:
                return Response({"detail": " ".join(e.messages)}, status=400)
            except IntegrityError:
                return Response({"detail": "Duplicate or invalid record."}, status=400)
        return api_view(methods)(authentication_classes([TokenAuthentication])(
            permission_classes([IsAuthenticated])(inner)))
    return deco


def profile(request):
    me = User.objects.select_related("role", "organization").filter(
        auth_user=request.user, is_delete=False).first()
    if not me:
        raise PermissionDenied("No user profile for this login.")
    # Super admin opened one organization: limit this request to it (in memory only, never saved)
    org_id = request.query_params.get("organization", "")
    if org_id.isdigit() and (
            request.user.is_superuser or role_of(me) == "SUPER_ADMIN"):
        me.organization_id = int(org_id)
    return me


def role_of(me):
    return me.role.name if me.role else ""


def is_admin(me):
    return me.auth_user.is_superuser or role_of(me) in ADMIN_ROLES


def require_admin(request):
    me = profile(request)
    if not is_admin(me):
        raise PermissionDenied("You do not have permission for this action.")
    return me


def scoped(me, qs, field="organization"):
    """Limit a queryset to the caller's organization. Only a super admin with no organization sees all."""
    if me.organization_id:
        return qs.filter(**{f"{field}_id": me.organization_id})
    if me.auth_user.is_superuser or role_of(me) == "SUPER_ADMIN":
        return qs
    return qs.none()


def people_qs(me, module="timesheets"):
    qs = scoped(me, User.objects.filter(is_delete=False, is_active=True, organization__isnull=False))
    qs = qs.exclude(Q(role__name="SUPER_ADMIN") & ~Q(pk=me.pk))  # a super admin still sees their own record
    if not sees_all(me, module):
        qs = qs.filter(pk=me.pk)
    return qs.select_related("auth_user", "role", "team", "shift", "organization")


def get_person(me, pk, module="timesheets"):
    try:
        person = people_qs(me, module).filter(pk=pk).first()
    except (ValidationError, ValueError):
        person = None
    if not person:
        raise NotFound("Employee not found.")
    return person


def parse_date(value):
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise ParseError("Date must be YYYY-MM-DD.")


def parse_time(value):
    try:
        return time.fromisoformat(str(value))
    except ValueError:
        raise ParseError("Time must be HH:MM.")


def hm(value):
    return value.strftime("%H:%M") if value else None


def monday():
    today = timezone.localdate()
    return today - timedelta(days=today.weekday())


def require_own(me, action):
    """Own entry: Timesheet access, illana My Timesheet la kuduththa access."""
    mine = f"my_timesheet.{action}"
    if not (can(me, f"timesheets.{action}") or (is_managed(me, "my_timesheet") and can(me, mine))):
        raise PermissionDenied("You have view-only access to timesheets.")


# ---------------- serializers ----------------
def shift_data(s):
    data = {"name": s.name, "workDays": s.work_days, "rota": s.is_rotational, "start": hm(s.start_time),
            "end": hm(s.end_time), "brk": s.break_minutes / 60, "tz": s.tz, "desc": s.description}
    return data


def holiday_map(me, people):
    """{user_id: {date: name}} - assigned holidays first, else org holiday sets for the employee's country."""
    assignments = list(scoped(me, HolidayAssignment.objects.filter(is_delete=False), "holiday_set__organization")
                       .exclude(status="Expired").prefetch_related("holidays"))
    sets = list(scoped(me, HolidaySet.objects.filter(is_delete=False)))
    by_set = {}
    for h in Holiday.objects.filter(holiday_set__in=sets, is_delete=False):
        by_set.setdefault(h.holiday_set_id, []).append(h)

    out = {}
    for p in people:
        mine = [a for a in assignments if a.employee_id == p.pk or (p.team_id and a.team_id == p.team_id)]
        days = {}
        for a in mine:
            chosen = [h for h in a.holidays.all() if not h.is_delete]
            if a.holiday_id:
                chosen.append(a.holiday)
            for h in chosen or by_set.get(a.holiday_set_id, []):
                if a.valid_from <= h.date <= a.valid_until:
                    days[h.date.isoformat()] = h.name
        if not mine:
            names = {p.country.lower(), p.get_country_display().lower()}
            for s in sets:
                if s.organization_id == p.organization_id and s.country.lower() in names:
                    for h in by_set.get(s.id, []):
                        days[h.date.isoformat()] = h.name
        out[p.pk] = days
    return out


def person_data(p, leaves, holidays):
    return {
        "id": str(p.pk), "code": p.user_code,
        "name": p.auth_user.get_full_name() or p.auth_user.username,
        "role": p.designation or (p.role.get_name_display() if p.role else "Employee"),
        "dept": p.department or "General",
        "team": str(p.team_id) if p.team_id and not p.team.is_delete else "",
        "rule": str(p.shift_id) if p.shift_id and not p.shift.is_delete else "none",
        "rotaOffset": p.rota_offset, "country": p.country,
        "org": p.organization.name, "leaves": leaves, "holidays": holidays,
    }


def entry_data(t):
    tz = ZoneInfo(t.user.shift.tz if t.user.shift else timezone.get_current_timezone_name())
    local = lambda v: v.astimezone(tz).strftime("%H:%M") if v else None
    std = t.standard_hours if t.standard_hours is not None else t.default_standard_hours()
    return {
        "employee": str(t.user_id), "date": t.work_date.isoformat(),
        "inT": local(t.check_in), "outT": local(t.check_out), "brk": t.break_minutes / 60,
        "shS": hm(t.shift_start), "shE": hm(t.shift_end), "std": float(std),
        "hours": float(t.total_working_hours), "ot": float(t.overtime_hours),
        "calcHours": float(t.calculated_working_hours),
        "status": "Approved" if t.status == "APPROVED" else "Pending",
        "notes": t.notes, "extra": t.extra_fields, "works": t.works, "edited": t.is_edited,
    }


# ---------------- APIs ----------------
@endpoint(["GET"])
def setup(request):
    """Everything both tabs need: shifts, teams, managers, employees."""
    me = profile(request)
    see_all = sees_all(me, "timesheets") or sees_all(me, "scheduler")
    people = list(people_qs(me, "timesheets" if sees_all(me, "timesheets") else "scheduler"))
    ids = [p.pk for p in people]

    leaves = {}
    for lv in LeaveRequest.objects.filter(employee_id__in=ids, status="APPROVED", is_delete=False):
        d = lv.start_date
        while d <= lv.end_date:
            leaves.setdefault(lv.employee_id, []).append(d.isoformat())
            d += timedelta(days=1)
    holidays = holiday_map(me, people)

    # "none" = used only for employees who have no shift assigned yet
    shifts = {"none": {"name": "No shift assigned", "workDays": [1, 2, 3, 4, 5], "rota": False,
                       "start": "09:00", "end": "18:00", "brk": 1, "tz": "Asia/Kolkata", "desc": "Mon–Fri"}}
    for s in scoped(me, Shift.objects.filter(is_delete=False)):
        shifts[str(s.pk)] = shift_data(s)

    teams = scoped(me, Team.objects.filter(is_delete=False)).order_by("name")
    if not see_all:
        teams = teams.filter(pk=me.team_id)
    teams = list(teams)
    managers = scoped(me, TeamManager.objects.filter(is_delete=False)).order_by("name") if see_all else []
    tasks = scoped(me, OrganizationUIConfig.objects.filter(key="timesheet_tasks")).first()

    return Response({
        "isAdmin": see_all, "me": str(me.pk),
        "shifts": shifts,
        "tasks": tasks.value if tasks and isinstance(tasks.value, list) else [],
        "teams": [{"id": str(t.pk), "name": t.name, "lead": str(t.lead_id) if t.lead_id else None} for t in teams],
        "managers": [{"id": str(m.pk), "name": m.name,
                      "teamIds": [str(t.pk) for t in teams if t.manager_id == m.pk]} for m in managers],
        "employees": [person_data(p, leaves.get(p.pk, []), holidays.get(p.pk, {})) for p in people],
    })


@endpoint(["GET"])
def entries(request):
    """GET ?from=YYYY-MM-DD&to=YYYY-MM-DD"""
    me = profile(request)
    start, end = parse_date(request.query_params.get("from")), parse_date(request.query_params.get("to"))
    if not 0 <= (end - start).days <= 62:
        raise ParseError("Date range must be between 1 and 63 days.")
    qs = Timesheet.objects.filter(is_delete=False, work_date__range=(start, end), user__in=people_qs(me)
                                  ).select_related("user__shift")
    return Response([entry_data(t) for t in qs])


def clean_works(value):
    try:
        return [{"task": str(w["task"])[:80], "hours": round(float(w["hours"]), 2)} for w in value or []]
    except (KeyError, TypeError, ValueError):
        raise ParseError("Each work item needs a task and hours.")


@endpoint(["POST"])
def plan_work(request):
    """{date, works}: what I plan to do on an upcoming day."""
    me = profile(request)
    person = get_person(me, me.pk)
    require_own(me, "create")
    day = parse_date(request.data.get("date"))
    if day <= timezone.localdate():
        raise ValidationError("Plan only upcoming days.")
    t = Timesheet.objects.select_for_update().filter(user=person, work_date=day, is_delete=False).first()
    if not t:
        shift = person.shift
        t = Timesheet(user=person, organization=person.organization, work_date=day,
                      shift_start=shift.start_time if shift else None, shift_end=shift.end_time if shift else None,
                      standard_hours=shift.standard_hours if shift else Decimal("8.00"))
    t.works = clean_works(request.data.get("works"))
    t.save()
    return Response(entry_data(t))


@endpoint(["POST"])
def save_entry(request):
    """Create / edit one employee-day. Only the keys that are sent are changed."""
    me = profile(request)
    d = request.data
    person = get_person(me, d.get("employee"))
    own = person.pk == me.pk
    admin = is_admin(me) or not own  # matravanga entry na, keezha permission check aagum
    if not admin:  # employees can edit only their own day, not shift or standard hours
        d = {k: d[k] for k in ("employee", "date", "inT", "outT", "brk", "notes", "works") if k in d}
    day = parse_date(d.get("date"))
    if day < monday():
        raise ValidationError("This week is locked.")
    if day > timezone.localdate():
        raise ValidationError("Cannot record time for a future day.")

    t = Timesheet.objects.select_for_update().filter(user=person, work_date=day, is_delete=False).first()
    action = "update" if t and t.check_in else "create"
    if own:
        require_own(me, action)
    else:
        require(me, f"timesheets.{action}")
    if not t:
        # saved empty first, so there is no "calculated" baseline for a manually filled day
        shift = person.shift
        t = Timesheet.objects.create(
            user=person, organization=person.organization, work_date=day,
            shift_start=shift.start_time if shift else None, shift_end=shift.end_time if shift else None,
            standard_hours=shift.standard_hours if shift else Decimal("8.00"),
        )

    if not admin and t.status == "APPROVED":
        raise ValidationError("This day is already approved.")
    if "works" in d:
        t.works = clean_works(d["works"])

    tz = ZoneInfo(person.shift.tz if person.shift else timezone.get_current_timezone_name())
    old = entry_data(t)
    try:
        if "brk" in d:
            t.break_minutes = round(float(d["brk"]) * 60)
        if d.get("std") not in (None, ""):
            t.standard_hours = Decimal(str(d["std"])).quantize(Decimal("0.01"))
    except (ValueError, TypeError, InvalidOperation):
        raise ParseError("Break and standard hours must be numbers.")
    if t.break_minutes < 0:
        raise ParseError("Break cannot be negative.")
    if d.get("shS"):
        t.shift_start = parse_time(d["shS"])
    if d.get("shE"):
        t.shift_end = parse_time(d["shE"])

    in_t, out_t = d.get("inT") or old["inT"], d.get("outT") or old["outT"]
    if not in_t or not out_t:
        raise ParseError("Enter both clock in and clock out.")
    if (in_t, out_t) != (old["inT"], old["outT"]):
        start = datetime.combine(day, parse_time(in_t), tzinfo=tz)
        end = datetime.combine(day, parse_time(out_t), tzinfo=tz)
        if end <= start:  # overnight shift
            end += timedelta(days=1)
        t.check_in, t.check_out = start, end

    if "notes" in d:
        t.notes = str(d["notes"] or "")
    if "extra" in d:
        t.extra_fields = [{"k": str(x.get("k", ""))[:30], "v": str(x.get("v", ""))[:60]}
                          for x in (d["extra"] or []) if isinstance(x, dict) and x.get("k")]
    shift = person.shift
    t.is_edited = (t.calculated_check_in is None or
                   (shift is not None and (t.shift_start, t.shift_end) != (shift.start_time, shift.end_time)) or
                   (t.check_in, t.check_out, t.break_minutes, t.standard_hours) !=
                   (t.calculated_check_in, t.calculated_check_out, t.calculated_break_minutes,
                    t.calculated_standard_hours))
    if not admin:  # the employee's own submission is the baseline that Reset returns to
        t.capture_calculated_values()
        t.is_edited = False
    if t.status != "APPROVED":
        t.status = "SUBMITTED"
    t.save()  # model sends an edited APPROVED row back to SUBMITTED
    return Response(entry_data(t))


@endpoint(["POST"])
def approve(request):
    """{items: [{employee, date}]}. Locked and incomplete days are skipped."""
    me = profile(request)
    require(me, "timesheets.approve")
    items = request.data.get("items") or []
    if len(items) > 1:
        require(me, "timesheets.approve.bulk")
    done = []
    for item in items:
        person = get_person(me, item.get("employee"))
        t = Timesheet.objects.select_for_update().filter(
            user=person, work_date=parse_date(item.get("date")), is_delete=False).first()
        if not t or t.is_locked or not (t.check_in and t.check_out) or t.status == "APPROVED":
            continue
        t.status, t.approved_by = "APPROVED", me
        t.save()
        done.append(entry_data(t))
    return Response(done)


@endpoint(["POST"])
def reset(request):
    """Back to the system-calculated values. A manually filled day goes back to 'missing'."""
    me = profile(request)
    require(me, "timesheets.reset")
    person = get_person(me, request.data.get("employee"))
    t = Timesheet.objects.select_for_update().filter(
        user=person, work_date=parse_date(request.data.get("date")), is_delete=False).first()
    if not t:
        raise NotFound("Timesheet not found.")
    if t.is_locked:
        raise ValidationError("This week is locked.")
    t.status = "SUBMITTED"
    t.save()  # an approved row must be un-approved before the model lets it be removed
    if t.calculated_check_in is None and t.calculated_check_out is None:
        t.is_delete = True
    else:
        t.reset_to_calculated()
        shift = person.shift
        t.shift_start = shift.start_time if shift else None
        t.shift_end = shift.end_time if shift else None
    t.notes, t.extra_fields = "", []
    t.save()
    return Response({"removed": t.is_delete, "entry": None if t.is_delete else entry_data(t)})