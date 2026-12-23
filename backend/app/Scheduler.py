# app/scheduler.py  -  Scheduler APIs: plans, teams, managers
import uuid

from django.core.exceptions import ValidationError
from django.utils import timezone
from datetime import timedelta
from django.contrib.auth.models import User as AuthUser
from rest_framework.exceptions import NotFound, ParseError, PermissionDenied
from rest_framework.response import Response

from .access import require
from .models import COUNTRY_CHOICES, SchedulePlan, Team, TeamManager, User
from .timesheet import (endpoint, get_person, hm, parse_date, parse_time, people_qs, profile,
                        scoped)


def plan_data(p):
    return {"id": str(p.pk), "empId": str(p.user_id), "date": p.date.isoformat(), "start": hm(p.start_time),
            "end": hm(p.end_time), "type": p.plan_type, "title": p.title, "note": p.note,
            "ack": p.is_acknowledged}


def find(qs, pk, label):
    obj = qs.filter(pk=pk).first()
    if not obj:
        raise NotFound(f"{label} not found.")
    return obj


def my_plans(me):
    return SchedulePlan.objects.filter(is_delete=False, user__in=people_qs(me, "scheduler"))


def apply_plan(plan, d):
    if "date" in d:
        plan.date = parse_date(d["date"])
    if "start" in d:
        plan.start_time = parse_time(d["start"])
    if "end" in d:
        plan.end_time = parse_time(d["end"])
    for key, field in (("type", "plan_type"), ("title", "title"), ("note", "note")):
        if key in d:
            setattr(plan, field, str(d[key] or ""))


@endpoint(["GET", "POST"])
def plans(request):
    if request.method == "GET":
        me = profile(request)
        today = timezone.localdate()
        start = parse_date(request.query_params.get("from") or today - timedelta(days=365))
        end = parse_date(request.query_params.get("to") or today + timedelta(days=365))
        return Response([plan_data(p) for p in my_plans(me).filter(date__range=(start, end)).order_by("date", "created_at", "pk")])

    me = profile(request)
    require(me, "scheduler.schedule.create")
    d = request.data
    target = str(d.get("target") or "")  # "e:<userId>" or "t:<teamId>"
    if target.startswith("t:"):
        require(me, "scheduler.schedule.assign_team")
        team = find(scoped(me, Team.objects.filter(is_delete=False)), target[2:], "Team")
        users = list(people_qs(me, "scheduler").filter(team=team))
    else:
        users = [get_person(me, target[2:], "scheduler")]
    if not users:
        raise ParseError("This team has no members.")
    if not all(k in d for k in ("date", "start", "end", "title")):
        raise ParseError("Date, start, end and title are required.")

    created = []
    for user in users:
        plan = SchedulePlan(organization=user.organization, user=user, created_by=me)
        apply_plan(plan, d)
        plan.save()
        created.append(plan_data(plan))
    return Response(created, status=201)


@endpoint(["PATCH", "DELETE"])
def plan_detail(request, pk):
    me = profile(request)
    require(me, "scheduler.schedule.delete" if request.method == "DELETE" else "scheduler.schedule.update")
    plan = find(my_plans(me), pk, "Plan")
    if request.method == "DELETE":
        plan.is_delete = True
        plan.save()
        return Response(status=204)
    apply_plan(plan, request.data)
    plan.is_acknowledged = False  # changed plan must be acknowledged again
    plan.save()
    return Response(plan_data(plan))


@endpoint(["POST"])
def plan_ack(request, pk):
    me = profile(request)
    plan = find(SchedulePlan.objects.filter(is_delete=False), pk, "Plan")
    if plan.user_id != me.pk:
        raise PermissionDenied("You can acknowledge only your own plans.")
    plan.is_acknowledged = True
    plan.save()
    return Response(plan_data(plan))


# ---------------- teams ----------------
def create_member(data, org):
    """Member added from the team popup. No login until they are invited / given a password."""
    name = str(data.get("name") or "").strip()
    if not name:
        raise ParseError("Member name is required.")
    auth = AuthUser(username=f"member_{uuid.uuid4().hex[:12]}", first_name=name[:150])
    auth.set_unusable_password()
    auth.save()
    country = data.get("country")
    return User.objects.create(
        auth_user=auth, organization=org, designation=str(data.get("role") or "")[:150],
        department=str(data.get("dept") or "")[:150],
        country=country if country in dict(COUNTRY_CHOICES) else "IN")


def save_team(me, team, d):
    ids = [str(i) for i in d.get("members") or []]
    fresh = {str(p.get("id")): p for p in d.get("newPeople") or []}
    existing = [get_person(me, i, "scheduler") for i in ids if i not in fresh]
    org = team.organization if team.pk else (me.organization or (existing[0].organization if existing else None))
    if not org:
        raise ParseError("Pick at least one existing employee so the organization is known.")
    if any(u.organization_id != org.pk for u in existing):
        raise ParseError("All members must belong to the same organization.")

    if team.pk and set(ids) != {str(pk) for pk in User.objects.filter(team=team).values_list("pk", flat=True)}:
        require(me, "scheduler.teams.members")

    made = {key: create_member(p, org) for key, p in fresh.items() if key in ids}
    members = existing + list(made.values())
    lead_id = str(d.get("lead") or "")
    lead = made.get(lead_id) or next((u for u in existing if str(u.pk) == lead_id), None)

    team.organization = org
    team.name = str(d.get("name") or "")
    team.lead = lead
    team.save()
    pks = [u.pk for u in members]
    User.objects.filter(team=team).exclude(pk__in=pks).update(team=None)
    User.objects.filter(pk__in=pks).update(team=team)
    return Response({"id": str(team.pk)})


@endpoint(["POST"])
def teams(request):
    me = profile(request)
    require(me, "scheduler.teams.create")
    return save_team(me, Team(), request.data)


@endpoint(["PUT", "DELETE"])
def team_detail(request, pk):
    me = profile(request)
    require(me, "scheduler.teams.delete" if request.method == "DELETE" else "scheduler.teams.update")
    team = find(scoped(me, Team.objects.filter(is_delete=False)), pk, "Team")
    if request.method == "DELETE":
        User.objects.filter(team=team).update(team=None)
        team.is_delete = True
        team.save()
        return Response(status=204)
    return save_team(me, team, request.data)


# ---------------- managers ----------------
def save_manager(me, manager, d):
    all_teams = scoped(me, Team.objects.filter(is_delete=False))
    chosen = [find(all_teams, i, "Team") for i in d.get("teamIds") or []]
    org = manager.organization if manager.pk else (me.organization or (chosen[0].organization if chosen else None))
    if not org:
        raise ParseError("Pick at least one team.")
    if any(t.organization_id != org.pk for t in chosen):
        raise ParseError("Teams must belong to the same organization.")
    current = set(Team.objects.filter(manager=manager).values_list("pk", flat=True)) if manager.pk else set()
    if {t.pk for t in chosen} != current:
        require(me, "scheduler.managers.assign")
    manager.organization = org
    manager.name = str(d.get("name") or "")
    manager.save()
    pks = [t.pk for t in chosen]
    Team.objects.filter(manager=manager).exclude(pk__in=pks).update(manager=None)
    Team.objects.filter(pk__in=pks).update(manager=manager)
    return Response({"id": str(manager.pk)})


@endpoint(["POST"])
def managers(request):
    me = profile(request)
    require(me, "scheduler.managers.create")
    return save_manager(me, TeamManager(), request.data)


@endpoint(["PUT", "DELETE"])
def manager_detail(request, pk):
    me = profile(request)
    require(me, "scheduler.managers.delete" if request.method == "DELETE" else "scheduler.managers.update")
    manager = find(scoped(me, TeamManager.objects.filter(is_delete=False)), pk, "Manager")
    if request.method == "DELETE":
        Team.objects.filter(manager=manager).update(manager=None)
        manager.is_delete = True
        manager.save()
        return Response(status=204)
    return save_manager(me, manager, request.data)