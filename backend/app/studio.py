"""Question bank, templates, quiz marks and certificates."""
import json, uuid
from decimal import Decimal, InvalidOperation, ROUND_DOWN, ROUND_HALF_UP
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.urls import path
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .content import EDITOR_ROLES, current_user, get_course
from .models import Course, CourseTemplate, IssuedCertificate, Question, QuizAttempt, User

QUIZ = {"mcq", "multi", "tf", "short"}
TYPES = {t for t, _ in Question.TYPES}


class Api(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]


def num(value, default=0):
    try:
        n = Decimal(str(value))
        return n if n.is_finite() else Decimal(default)
    except (InvalidOperation, ValueError):
        return Decimal(default)


def cents(value):
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def find_course(user, key):
    """key = server UUID, or the frontend course.id (Course.client_id)."""
    try:
        lookup = {"pk": uuid.UUID(str(key))}
    except ValueError:
        lookup = {"client_id": str(key)}
    row = get_object_or_404(Course, organization_id=user.organization_id, is_delete=False, **lookup)
    return get_course(user, row.pk)  # same permission checks as before


# ---------- question bank ----------
def question_fields(d):
    if not isinstance(d, dict) or d.get("type") not in TYPES or not str(d.get("question") or "").strip():
        raise ValidationError(["Each question needs a valid type and question text."])
    marks = num(d.get("marks"), 1)
    if not 0 <= marks < 10000:
        raise ValidationError(["Marks must be between 0 and 9999."])
    return {
        "type": d["type"], "question": str(d["question"]).strip(), "marks": cents(marks),
        "category": str(d.get("category") or "")[:100],
        "options": d.get("options") or [], "correct": d.get("correct") or [],
        "option_marks": d.get("optionMarks") or [], "pairs": d.get("pairs") or [],
        "answer": str(d.get("answer") or ""), "description": str(d.get("description") or ""),
        "explanation": str(d.get("explanation") or ""), "branching": d.get("branching") or {},
        "mandatory": bool(d.get("mandatory", True)),
    }


def question_json(q):
    return {"id": str(q.pk), "type": q.type, "question": q.question, "category": q.category,
            "marks": format(q.marks.normalize(), "f"), "options": q.options, "correct": q.correct,
            "optionMarks": q.option_marks or None, "pairs": q.pairs, "answer": q.answer,
            "description": q.description, "explanation": q.explanation,
            "branching": q.branching, "mandatory": q.mandatory}


class Questions(Api):
    def get(self, request):
        user = current_user(request, editor=True)
        rows = Question.objects.filter(organization_id=user.organization_id, is_delete=False).order_by("pk")
        return Response([question_json(q) for q in rows])

    def post(self, request):
        """One question, or a list (bulk upload)."""
        user = current_user(request, editor=True)
        many = isinstance(request.data, list)
        items = [question_fields(d) for d in (request.data if many else [request.data])]
        with transaction.atomic():
            made = [Question.objects.create(organization_id=user.organization_id, created_by=user, **f) for f in items]
        data = [question_json(q) for q in made]
        return Response(data if many else data[0])


class QuestionItem(Api):
    def get_row(self, request, pk):
        user = current_user(request, editor=True)
        return get_object_or_404(Question, pk=pk, organization_id=user.organization_id, is_delete=False)

    def put(self, request, pk):
        q = self.get_row(request, pk)
        for key, value in question_fields(request.data).items():
            setattr(q, key, value)
        q.save()
        return Response(question_json(q))

    def delete(self, request, pk):
        q = self.get_row(request, pk)
        q.is_delete = True
        q.save(update_fields=["is_delete", "updated_at"])
        return Response({"ok": True})


# ---------- custom templates ----------
def template_fields(d):
    name, layout = str(d.get("name") or "").strip(), str(d.get("layoutType") or "")
    if not name or not layout:
        raise ValidationError(["Template name and layout are required."])
    return {"name": name[:150], "layout_type": layout[:30], "description": str(d.get("description") or "")[:300],
            "base_category": str(d.get("baseCategory") or "")[:100],
            "theme": d.get("theme") or {}, "overrides": d.get("overrides") or {}}


def template_json(t):
    return {"id": f"custom-{t.pk}", "name": t.name, "description": t.description, "layoutType": t.layout_type,
            "baseCategory": t.base_category, "theme": t.theme, "overrides": t.overrides}


class Templates(Api):
    def get(self, request):
        user = current_user(request, editor=True)
        rows = CourseTemplate.objects.filter(organization_id=user.organization_id, is_delete=False).order_by("-pk")
        return Response([template_json(t) for t in rows])

    def post(self, request):
        user = current_user(request, editor=True)
        t = CourseTemplate.objects.create(organization_id=user.organization_id, created_by=user,
                                          **template_fields(request.data))
        return Response(template_json(t))


class TemplateItem(Api):
    def get_row(self, request, pk):
        user = current_user(request, editor=True)
        return get_object_or_404(CourseTemplate, pk=pk, organization_id=user.organization_id, is_delete=False)

    def put(self, request, pk):
        t = self.get_row(request, pk)
        for key, value in template_fields(request.data).items():
            setattr(t, key, value)
        t.save()
        return Response(template_json(t))

    def delete(self, request, pk):
        t = self.get_row(request, pk)
        t.is_delete = True
        t.save(update_fields=["is_delete", "updated_at"])
        return Response({"ok": True})


# ---------- marks ----------
def points(slide):
    p = num(slide.get("pts"))
    return p if p > 0 else Decimal(1)


def score_slide(s, picked):
    """Same rules as scoreSlide() in Preview.js."""
    pts, layout = points(s), s.get("layout")
    if picked is None:
        return Decimal(0)
    if layout in ("mcq", "tf"):
        return pts if type(picked) is int and picked == s.get("answer") else Decimal(0)
    if layout == "short":
        accepted = [x.strip().lower() for x in str(s.get("accepted") or "").split(",") if x.strip()]
        return pts if str(picked).strip().lower() in accepted else Decimal(0)
    if not isinstance(picked, list):
        return Decimal(0)
    right = set(s.get("answers") or [])
    got = {x for x in picked if type(x) is int}
    hit, wrong = got & right, len(got - right)
    if not s.get("partial"):
        return pts if right and got == right else Decimal(0)
    if not right:
        return Decimal(0)
    marks, penalty = s.get("optionMarks"), bool(s.get("penalty"))
    # per-option marks from the question bank, only while they still add up to the slide points
    if (isinstance(marks, list) and len(marks) == len(s.get("options") or [])
            and all(0 <= i < len(marks) for i in right)
            and abs(sum(num(marks[i]) for i in right) - pts) < Decimal("0.02")):
        gained = sum((num(marks[i]) for i in hit), Decimal(0)) - (pts * wrong / len(right) if penalty else 0)
    else:
        gained = pts * max(0, len(hit) - (wrong if penalty else 0)) / len(right)
    return cents(min(pts, max(Decimal(0), gained)))


def first_set(*values):
    return next((v for v in values if v is not None and v != ""), None)


# ---------- certificate ----------
def certificate_json(c):
    return {"certificateId": c.certificate_id, "name": c.recipient_name, "courseId": str(c.course_id),
            "score": None if c.score is None else int(c.score), "issuedAt": c.issued_at.isoformat(),
            "design": c.design}


class Attempts(Api):
    """POST {answers: {slideId: answer}, name} -> marks + certificate (if earned)."""

    def post(self, request, pk):
        user = current_user(request)
        course = find_course(user, pk)
        pkg = course.packages.first()
        answers = request.data.get("answers")
        if not pkg:
            raise ValidationError(["This course is not published yet."])
        if not isinstance(answers, dict):
            raise ValidationError(["answers must be an object."])
        manifest = json.loads((Path(settings.MEDIA_ROOT) / pkg.folder / "course.json").read_text("utf-8"))
        slides, meta = manifest["content"]["slides"], manifest.get("meta") or {}
        cfg = next((s.get("cfg") or {} for s in slides if s.get("layout") == "config"), {})
        mark = num(first_set(cfg.get("pass"), meta.get("pass"), 70), 70)
        tries = int(num(first_set(cfg.get("tries"), meta.get("tries"), 0)))
        quizzes = [s for s in slides if s.get("layout") in QUIZ]

        scored = [(score_slide(s, answers.get(str(s.get("id")))), points(s)) for s in quizzes]
        earned = sum((e for e, _ in scored), Decimal(0))
        total = sum((p for _, p in scored), Decimal(0))
        right = sum(1 for e, p in scored if e == p)
        percent = (earned * 100 / total if total else Decimal(100)).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
        passed = not quizzes or earned * 100 >= mark * total

        with transaction.atomic():
            User.objects.select_for_update().get(pk=user.pk)  # one submit at a time per learner
            used = QuizAttempt.objects.filter(course=course, user=user).count()
            learner = not (user.role and user.role.name in EDITOR_ROLES)  # editors can test without a limit
            if quizzes and tries > 0 and learner and used >= tries:
                raise ValidationError([f"No attempts left (limit {tries})."])
            QuizAttempt.objects.create(course=course, user=user, answers=answers, correct_count=right,
                                       question_count=len(quizzes), earned=earned, total=total,
                                       score=percent, pass_mark=mark, passed=passed)

            design = course.meta.get("certificate") or {}
            certificate = None
            if design.get("enabled", True) and (passed or design.get("issueOn") == "completion"):
                typed = str(request.data.get("name") or "").strip()
                name = user.auth_user.get_full_name().strip() or typed or user.auth_user.username
                score = percent if quizzes else None
                certificate, created = IssuedCertificate.objects.get_or_create(
                    course=course, user=user,
                    defaults={"certificate_id": f"LRN-{uuid.uuid4().hex[:10].upper()}",
                              "recipient_name": name[:200], "score": score, "design": design})
                if not created and score is not None and (certificate.score is None or score > certificate.score):
                    certificate.score = score  # keep the best mark, same ID and date
                    certificate.save()

        return Response({
            "right": right, "total": len(quizzes), "earned": float(earned), "pts": float(total),
            "pct": int(percent), "mark": float(mark), "passed": passed,
            "attemptsLeft": max(0, tries - used - 1) if tries > 0 and learner else None,
            "certificate": certificate_json(certificate) if certificate else None,
        })


class CertificateDesign(Api):
    """PUT /courses/<id>/certificate/ -> design only (works after publish too)."""

    def put(self, request, pk):
        course = find_course(current_user(request, editor=True), pk)
        if not isinstance(request.data, dict):
            raise ValidationError(["Certificate settings must be an object."])
        course.meta = {**course.meta, "certificate": request.data}
        course.save(update_fields=["meta", "updated_at"])
        return Response({"ok": True})


class MyCertificates(Api):
    def get(self, request):
        user = current_user(request)
        return Response([certificate_json(c) for c in IssuedCertificate.objects.filter(user=user).order_by("-issued_at")])