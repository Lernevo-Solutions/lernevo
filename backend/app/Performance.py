from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (PerformanceReviewCycle as Cycle, PerformanceCriteria as Criteria, PerformanceReview as Review,
                     PerformanceReviewQuestion as Question, PerformanceTeamSetting as TeamSetting,
                     OrganizationUIConfig as Config, Team, User)
from .GoalsReview import safe, name_of
from .Onboarding import HR_ROLES
from .Payslip import org_access

CRITERIA = ["Task Completion", "Work Quality", "Productivity", "Communication", "Teamwork", "Ownership", "Problem-Solving"]
CONFIG = ("scale", "reports", "kpis", "cycle-types")
COLORS = ["#315efb", "#8a5cf6", "#e16a9a", "#e79a28", "#20a889"]
# review keys that have their own column
COLUMNS = {"id", "employeeId", "teamId", "cycleId", "type", "date", "rating", "ratings", "status",
           "achievements", "strengths", "feedback", "improvement", "goals"}


def pk_of(value):
    """Server ids are numbers. Anything else ('C-123') is a new record from the screen."""
    return int(value) if str(value).isdigit() else None


def day(value):
    return timezone.datetime.strptime(value, "%Y-%m-%d").date() if value else None


def state(me, is_hr, manager):
    org = me.organization_id
    people = User.objects.filter(organization_id=org, is_delete=False, is_active=True).select_related("auth_user", "team__lead__auth_user")
    reviews = Review.objects.filter(employee__organization_id=org).select_related("employee").order_by("-id")
    if not manager:
        people, reviews = people.filter(pk=me.pk), reviews.filter(employee=me, status="COMPLETED")

    def review(r):
        extra = next((x["value"] for x in r.feedback_fields if x.get("id") == "_meta"), {})
        return {**extra, "id": str(r.id), "employeeId": r.employee.user_code,
                "cycleId": str(r.cycle_id) if r.cycle_id else "", "type": r.review_type,
                "date": r.review_date.isoformat() if r.review_date else "",
                "rating": float(r.overall_rating) if r.overall_rating is not None else None,
                "ratings": r.ratings, "status": r.status.title(), "achievements": r.achievements,
                "strengths": r.strengths, "feedback": r.feedback, "improvement": r.improvement, "goals": r.goals}

    rows = [review(r) for r in reviews]

    def employee(u):
        scores = [x["rating"] for x in rows if x["employeeId"] == u.user_code and x["status"] == "Completed" and x["rating"]]
        lead = u.team.lead if u.team else None
        return {"id": u.user_code, "name": name_of(u), "role": u.designation, "teamId": str(u.team_id or ""),
                "manager": name_of(lead) if lead else "", "rating": round(sum(scores) / len(scores), 1) if scores else 0}

    teams = []
    for i, t in enumerate(Team.objects.filter(organization_id=org, is_delete=False).order_by("id")):
        s = TeamSetting.objects.filter(team=t).first()
        teams.append({"id": str(t.id), "name": t.name, "color": (s and s.color) or COLORS[i % 5],
                      "enabled": s.is_enabled if s else True, "metrics": s.metrics if s else []})
    return {
        "myName": name_of(me),
        "employees": [employee(u) for u in people],
        "reviews": rows,
        "teams": teams,
        "cycles": [{"id": str(c.id), "name": c.name, "type": c.cycle_type, "start": c.start_date, "end": c.end_date,
                    "period": f"{c.start_date} – {c.end_date}", "deadline": c.deadline or "",
                    "reviewer": c.reviewer_label, "status": c.status.title(),
                    "teamIds": [str(t.id) for t in c.teams.all()]}
                   for c in Cycle.objects.filter(organization_id=org).order_by("-start_date")],
        "criteria": [{"id": str(c.id), "name": c.name, "description": c.description, "enabled": c.is_active,
                      "required": c.is_required, "teamIds": [str(t.id) for t in c.teams.all()]}
                     for c in Criteria.objects.filter(organization_id=org).order_by("order", "id")],
        "questions": [{"id": str(q.id), "text": q.question, "criterionId": str(q.criteria_id or ""),
                       "required": q.is_required, "enabled": q.is_active}
                      for q in Question.objects.filter(organization_id=org).order_by("id")],
        "config": {c.key[5:]: c.value for c in Config.objects.filter(organization_id=org, key__startswith="perf_")},
    }


def save_one(key, item, me):
    """Create or update one record. Returns its server id."""
    org, pk = me.organization_id, pk_of(item.get("id"))
    teams = Team.objects.filter(organization_id=org, is_delete=False)
    wanted = item.get("teamIds") or []
    chosen = teams.filter(pk__in=[x for x in wanted if pk_of(x)])

    if key == "employees":
        u = User.objects.get(organization_id=org, user_code=item["id"], is_delete=False)
        team = teams.get(pk=item["teamId"]) if pk_of(item.get("teamId")) else None
        User.objects.filter(pk=u.pk).update(team=team, designation=item.get("role", "")[:150])
        return u.user_code
    if key == "teams":
        t = teams.get(pk=pk) if pk else Team(organization_id=org)
        t.name = item["name"][:40]
        t.save()
        TeamSetting.objects.update_or_create(team=t, defaults={
            "color": item.get("color", ""), "is_enabled": item.get("enabled", True), "metrics": item.get("metrics") or []})
        return t.pk
    if key == "criteria":
        c = Criteria.objects.get(pk=pk, organization_id=org) if pk else Criteria(organization_id=org)
        c.name, c.description = item["name"][:150], item.get("description", "")
        c.is_active, c.is_required = item.get("enabled", True), item.get("required", False)
        c.save()
        # default criteria carry placeholder team ids: give those to every team
        c.teams.set(chosen if chosen or not wanted else teams)
        return c.pk
    if key == "questions":
        q = Question.objects.get(pk=pk, organization_id=org) if pk else Question(organization_id=org)
        cid = pk_of(item.get("criterionId"))
        q.question, q.criteria = item["text"], Criteria.objects.filter(pk=cid, organization_id=org).first() if cid else None
        q.is_required, q.is_active = item.get("required", False), item.get("enabled", True)
        q.save()
        return q.pk
    if key == "cycles":
        c = Cycle.objects.get(pk=pk, organization_id=org) if pk else Cycle(organization_id=org)
        c.name, c.cycle_type = item["name"][:150], item["type"]
        c.start_date, c.end_date, c.deadline = day(item["start"]), day(item["end"]), day(item.get("deadline"))
        c.reviewer_label, c.status = item.get("reviewer", "")[:150], item.get("status", "Draft")
        c.save()
        c.teams.set(chosen)
        return c.pk
    if key == "reviews":
        r = Review.objects.get(pk=pk, employee__organization_id=org) if pk else Review(reviewer=me)
        r.employee = User.objects.get(organization_id=org, user_code=item["employeeId"], is_delete=False)
        cid = pk_of(item.get("cycleId"))
        r.cycle = Cycle.objects.get(pk=cid, organization_id=org) if cid else None
        r.review_type, r.status = item.get("type", ""), item.get("status", "Draft")
        r.review_date = day(item.get("date")) or timezone.localdate()
        r.overall_rating = str(item["rating"]) if item.get("rating") else None
        r.ratings, r.goals = item.get("ratings") or {}, item.get("goals") or []
        for field in ("achievements", "strengths", "feedback", "improvement"):
            setattr(r, field, item.get(field) or "")
        # period, reviewer name, question answers, custom fields
        r.feedback_fields = [{"id": "_meta", "value": {k: v for k, v in item.items() if k not in COLUMNS}}]
        r.save()
        return r.pk
    raise ValidationError("Unknown section.")


def remove_one(key, value, me):
    org, pk = me.organization_id, pk_of(value)
    if key == "employees":  # never delete the login account, only take it out of the team
        User.objects.filter(organization_id=org, user_code=value).update(team=None)
    elif not pk:
        return
    elif key == "teams":
        Team.objects.filter(pk=pk, organization_id=org).update(is_delete=True)
    elif key == "cycles":
        if Review.objects.filter(cycle_id=pk).exists():
            raise ValidationError("This cycle has review history. Archive it instead.")
        Cycle.objects.filter(pk=pk, organization_id=org).delete()
    elif key == "reviews":
        Review.objects.filter(pk=pk, employee__organization_id=org, status="DRAFT").delete()
    else:
        {"criteria": Criteria, "questions": Question}[key].objects.filter(pk=pk, organization_id=org).delete()


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@org_access(safe, True)
def performance(request, me, manager):
    org = me.organization_id
    is_hr = getattr(me, "is_super", False) or bool(me.role and me.role.name in HR_ROLES)
    if not Config.objects.filter(organization_id=org, key="perf_seeded").exists():
        if not Criteria.objects.filter(organization_id=org).exists():
            for i, name in enumerate(CRITERIA):
                c = Criteria.objects.create(organization_id=org, name=name, order=i, is_required=True)
                c.teams.set(Team.objects.filter(organization_id=org, is_delete=False))
        Config.objects.create(organization_id=org, key="perf_seeded", value={})
    ids = {}
    if request.method == "POST":
        d = request.data
        key = d["key"]
        if not (is_hr or (manager and key == "reviews")):
            raise PermissionError
        if key in CONFIG:
            Config.objects.update_or_create(organization_id=org, key=f"perf_{key}", defaults={"value": d["value"]})
        else:
            for value in d.get("remove", []):
                remove_one(key, value, me)
            for item in d.get("upsert", []):
                new_id = str(save_one(key, item, me))
                if str(item.get("id")) != new_id:
                    ids[str(item["id"])] = new_id
            if key == "criteria":
                for i, value in enumerate(d.get("order", [])):
                    Criteria.objects.filter(pk=pk_of(ids.get(value, value)), organization_id=org).update(order=i)
    return Response({"ids": ids, "state": state(me, is_hr, manager),
                     "orgs": getattr(me, "org_choices", []), "orgId": org})