from functools import wraps
from django.core.exceptions import ValidationError, ObjectDoesNotExist
from django.db import transaction, IntegrityError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .access import can as has_access, is_managed
from .models import (Goal, GoalProgressUpdate as Update, GoalComment as Comment, GoalReviewCycle as Cycle,
                     GoalReviewQuestion as Question, GoalReview as Review, GoalReviewAnswer as Answer, Organization, User)

MANAGERS = {"ADMIN", "SUPER_ADMIN", "HR_MANAGER", "MANAGER"}  # see everyone's goals
QUESTIONS = [("self", "What did you achieve?", "Summarize the outcomes you delivered..."),
             ("self", "What challenges did you face?", "Describe challenges or blockers..."),
             ("self", "What helped you make progress?", "Mention resources, collaboration or support..."),
             ("self", "What would you improve next time?", "Share a lesson for the next cycle..."),
             ("manager", "Manager feedback", "Add clear, constructive feedback...")]


def pick_org(me, request):
    """Use the selected organization, then the user's active organization."""
    me.is_super = request.user.is_superuser or bool(me.role and me.role.name == "SUPER_ADMIN")
    me.org_choices = []
    if not me.is_super:
        return
    orgs = Organization.objects.filter(is_delete=False, is_active=True).order_by("name", "id")
    me.org_choices = [{"id": o.pk, "name": o.name} for o in orgs]
    ids = [o["id"] for o in me.org_choices]
    if ids:  # memory-la mattum; me.save() panna koodadhu
        wanted = request.query_params.get("org", "")
        default_org = me.organization_id if me.organization_id in ids else ids[0]
        me.organization_id = next((i for i in ids if str(i) == wanted), default_org)


def can(me, action):
    if getattr(me, "is_super", False):
        return True
    # Permissions page la manage pannaadha user ku pazhaya behaviour (role than decide pannum)
    if not is_managed(me, "goals"):
        return True
    return has_access(me, f"goals.{action}")


def require(me, action):
    if not can(me, action):
        raise PermissionError


def name_of(u):
    return (u.auth_user.get_full_name() or u.auth_user.username) if u else "Unknown"


def date_of(dt):
    return timezone.localtime(dt).date().isoformat()


def safe(fn):
    @wraps(fn)
    def inner(request):
        me = getattr(request.user, "lernevo_user", None)
        if me:
            pick_org(me, request)
        if not me or not me.organization_id:
            return Response({"detail": "Your account has no organization."}, status=403)
        try:
            with transaction.atomic():
                return fn(request, me, me.is_super or bool(me.role and me.role.name in MANAGERS))
        except PermissionError:
            return Response({"detail": "You are not allowed to do this."}, status=403)
        except ValidationError as e:
            return Response({"detail": " ".join(e.messages)}, status=400)
        except ObjectDoesNotExist:
            return Response({"detail": "Record not found."}, status=404)
        except IntegrityError:
            return Response({"detail": "Duplicate record."}, status=400)
        except (KeyError, ValueError, TypeError) as e:
            return Response({"detail": f"Invalid data: {e}"}, status=400)
    return inner


def goal_data(g):
    updates = list(g.progress_updates.all().order_by("created_at", "id"))
    review = getattr(g, "review", None)
    data = None
    if review:
        records = list(review.answers.all().order_by("id"))
        answers = {str(a.question_id): a.answer for a in records if a.question_id}
        data = {"rating": review.rating, "finalStatus": review.final_status, "selfSubmitted": review.self_submitted,
                "managerSubmitted": review.manager_submitted, "answers": answers,
                "answerDetails": [{"id": a.id, "questionId": str(a.question_id) if a.question_id else None,
                                   "label": a.question_label, "section": a.section, "answer": a.answer}
                                  for a in records]}
    return {
        "id": g.code, "title": g.title, "description": g.description, "employeeId": str(g.employee_id),
        "department": g.department, "type": g.goal_type, "category": g.category, "progress": g.progress,
        "status": g.computed_status, "statusOverride": g.status_override, "dueDate": g.due_date.isoformat(),
        "target": g.target, "actual": g.actual, "review": data,
        "keyResults": [{"id": k.id, "title": k.title, "done": k.done} for k in g.key_results.all()],
        "updates": [{"id": u.id, "date": date_of(u.created_at), "text": u.description} for u in updates],
        "progressHistory": [{"id": u.id, "description": u.description, "previousPercentage": u.previous_percentage,
                             "newPercentage": u.new_percentage, "updatedAt": u.created_at, "updatedBy": u.updated_by_role}
                            for u in updates if u.new_percentage is not None],
        "comments": [{"id": c.id, "author": name_of(c.author), "text": c.text}
                     for c in g.comments.filter(is_delete=False).order_by("created_at")],
    }


def state(me, manager):
    org = me.organization_id
    goals = Goal.objects.filter(organization_id=org, is_delete=False).order_by("-id")
    people = User.objects.filter(organization_id=org, is_delete=False, is_active=True).select_related("auth_user", "role")
    if not manager:
        goals, people = goals.filter(employee=me), people.filter(pk=me.pk)
    cycle = Cycle.objects.filter(organization_id=org, is_delete=False).order_by("-start_date").first()
    return {
        "me": str(me.pk), "myName": name_of(me),
        "canManageReviews": manager and can(me, "approve"),
        "orgs": getattr(me, "org_choices", []), "orgId": me.organization_id,
        "can": {a: can(me, a) for a in ("view", "create", "update", "delete", "approve")},
        "employees": [{"id": str(u.pk), "name": name_of(u), "department": u.department,
                       "role": u.designation or (u.role.name if u.role else "")} for u in people],
        "goals": [goal_data(g) for g in goals],
        "questions": [{"id": str(q.id), "section": q.section, "label": q.label, "placeholder": q.placeholder}
                      for q in Question.objects.filter(organization_id=org, is_delete=False).order_by("order", "id")],
        "cycle": {"name": cycle.name, "stage": cycle.current_stage} if cycle else None,
    }


def add_progress(g, me, percent, text):
    percent = int(percent)
    if not 0 <= percent <= 100:
        raise ValidationError("Progress must be between 0 and 100.")
    Update.objects.create(goal=g, description=text or "Progress updated", previous_percentage=g.progress,
                          new_percentage=percent, updated_by=me,
                          updated_by_role=me.role.get_name_display() if me.role else "")
    g.progress = percent
    g.save()


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@safe
def goals(request, me, manager):
    org = me.organization_id
    require(me, "view")
    if not Question.objects.filter(organization_id=org).exists():
        for i, (section, label, hint) in enumerate(QUESTIONS):
            Question.objects.create(organization_id=org, section=section, label=label, placeholder=hint, order=i)
    today = timezone.localdate()
    if not Cycle.objects.filter(organization_id=org).exists():
        q = (today.month - 1) // 3
        Cycle.objects.create(organization_id=org, name=f"Q{q + 1} {today.year}",
                             start_date=today.replace(month=q * 3 + 1, day=1),
                             end_date=today.replace(month=q * 3 + 3, day=31 if q in (0, 3) else 30))
    if request.method == "GET":
        if "review_goal" in request.query_params:
            visible = Goal.objects.filter(organization_id=org, is_delete=False)
            if not manager:
                visible = visible.filter(employee=me)
            goal = visible.get(code=request.query_params["review_goal"])
            return Response({"goal": goal_data(goal), "employeeName": name_of(goal.employee)})
        return Response(state(me, manager))
    d = request.data
    action = d["action"]
    visible = Goal.objects.select_for_update().filter(organization_id=org, is_delete=False)
    if not manager:
        visible = visible.filter(employee=me)

    if action == "goal_save":
        require(me, "update" if d.get("id") else "create")
        g = visible.get(code=d["id"]) if d.get("id") else Goal(organization_id=org, created_by=me)
        person = User.objects.get(pk=d["employeeId"], organization_id=org, is_delete=False)
        if not manager and person.pk != me.pk:
            raise PermissionError
        previous = g.progress
        g.employee = person
        for key, field in {"title": "title", "description": "description", "department": "department", "type": "goal_type",
                           "category": "category", "target": "target", "actual": "actual", "dueDate": "due_date"}.items():
            if key in d:
                setattr(g, field, d[key] or "")
        g.status_override = d.get("statusOverride") or None
        g.due_date = timezone.datetime.strptime(d["dueDate"], "%Y-%m-%d").date()
        percent = int(d.get("progress") or 0)
        g.save()
        if percent != previous:
            add_progress(g, me, percent, "Progress changed while editing the goal")
    elif action == "goal_delete":
        require(me, "delete")
        if not manager:
            raise PermissionError
        g = visible.get(code=d["id"])
        g.is_delete = True
        g.save()
    elif action == "progress":
        require(me, "update")
        add_progress(visible.get(code=d["id"]), me, d["progress"], d.get("description", "").strip())
    elif action == "comment":
        require(me, "update")
        text = d["text"].strip()
        if not text:
            raise ValidationError("Comment is empty.")
        Comment.objects.create(goal=visible.get(code=d["id"]), author=me, text=text)
    elif action == "review":
        g = visible.get(code=d["id"])
        approver = manager and can(me, "approve") and g.employee_id != me.pk
        owner = g.employee_id == me.pk
        section = d.get("section") or ("self" if owner else "manager")
        if section == "self":
            require(me, "update")
            if not owner and not approver:
                raise PermissionError
        elif section == "manager":
            if not approver:
                raise PermissionError
        else:
            raise ValidationError("Unknown review section.")
        review, _ = Review.objects.get_or_create(goal=g, defaults={
            "cycle": Cycle.objects.filter(organization_id=org, is_delete=False).order_by("-start_date").first()})
        for question in Question.objects.filter(organization_id=org, is_delete=False):
            key = str(question.id)
            if question.section == section and key in d["answers"]:
                Answer.objects.update_or_create(review=review, question=question, defaults={
                    "answer": d["answers"][key], "question_label": question.label, "section": question.section})
        if section == "manager":
            review.reviewer = me
            review.rating = int(d.get("rating") or review.rating)
            review.final_status = d.get("finalStatus") or ""
        if d.get("submitted"):
            if section == "self":
                review.self_submitted = True
            else:
                review.manager_submitted = True
        review.save()
    elif action in ("question_add", "question_update", "question_delete"):
        require(me, "update")
        if not me.role or me.role.name != "SUPER_ADMIN":
            raise PermissionError
        if action == "question_add":
            Question.objects.create(organization_id=org, section=d["section"], label=d["label"], order=100)
        else:
            question = Question.objects.get(pk=d["id"], organization_id=org, is_delete=False)
            if action == "question_delete":
                question.is_delete = True
            else:
                question.label = d["label"]
            question.save()
    else:
        raise ValidationError("Unknown action.")
    return Response(state(me, manager))
