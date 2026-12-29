from django.core.exceptions import ValidationError
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (JobVacancy as Job, JobApplicant as Applicant, JobPortalOption as Option,
                     JobPortalSettings as Settings, User)
from .Onboarding import access_view, can as has_key, need as need_key
from .Payslip import org_access


def can(me, key):
    return getattr(me, "is_super", False) or has_key(me, key)


def need(me, key):
    if not getattr(me, "is_super", False):
        need_key(me, key)

# frontend key -> model field
JOB = {"title": "title", "department": "department", "location": "location", "workMode": "work_mode", "type": "job_type",
       "level": "level", "openings": "openings", "manager": "manager", "expMin": "exp_min", "expMax": "exp_max",
       "qualification": "qualification", "skills": "skills", "description": "description", "currency": "currency",
       "payFreq": "pay_freq", "salMin": "sal_min", "salMax": "sal_max", "shift": "shift", "hoursPerWeek": "hours_per_week",
       "workDays": "work_days", "deadline": "deadline", "joiningDate": "joining_date", "probation": "probation",
       "status": "status", "urgent": "urgent", "internalOpen": "internal_open"}
APP = {"name": "name", "email": "email", "phone": "phone", "experience": "experience", "expectedPay": "expected_pay",
       "noticePeriod": "notice_period", "isEmployee": "is_employee", "empId": "emp_id", "designation": "designation",
       "department": "department", "tenure": "tenure", "status": "status", "appliedOn": "applied_on"}
KINDS = {"department": "department", "type": "type", "workMode": "work_mode", "level": "level", "shift": "shift", "payFreq": "pay_freq"}
DEFAULTS = {"department": ["Engineering", "Human Resources", "Finance", "Sales", "Marketing", "Operations", "Design"],
            "type": ["Full-time", "Part-time", "Internship", "Contract"], "work_mode": ["On-site", "Hybrid", "Remote"],
            "level": ["Fresher", "Junior", "Mid", "Senior", "Lead"], "shift": ["Day", "Night", "Rotational", "Flexible"],
            "pay_freq": ["Weekly", "Bi-weekly", "Every 28 days", "Semi-monthly", "Monthly"]}
NULLABLE = {"deadline", "joiningDate", "expectedPay"}


def fill(obj, mapping, data):
    for key, field in mapping.items():
        if key in data:
            value = data[key]
            if value == "" and key in NULLABLE:
                value = None
            elif value == "" and key == "appliedOn":
                continue
            setattr(obj, field, value)
    obj.save()


def dump(obj, mapping):
    out = {}
    for key, field in mapping.items():
        value = getattr(obj, field)
        if key in ("salMin", "salMax", "experience", "expectedPay"):
            value = float(value or 0)
        out[key] = "" if value is None else value
    return out


def state(org):
    jobs = Job.objects.filter(organization_id=org, is_delete=False).order_by("-id")
    apps = Applicant.objects.filter(vacancy__organization_id=org, vacancy__is_delete=False, is_delete=False).order_by("id")
    options = {key: list(Option.objects.filter(organization_id=org, kind=kind, is_delete=False)
                         .order_by("order", "id").values_list("value", flat=True)) for key, kind in KINDS.items()}
    s = Settings.objects.filter(organization_id=org).first()
    return {
        "jobs": [{**dump(j, JOB), "id": j.id, "code": j.code, "postedOn": j.posted_on} for j in jobs],
        "applicants": [{**dump(a, APP), "id": a.id, "jobId": a.vacancy_id} for a in apps],
        "departments": options.pop("department"),
        "options": options,
        "ui": {"title": s.title, "sub": s.sub, "theme": s.theme, "labels": s.labels} if s else {},
    }


def set_options(org, kind, values):
    Option.objects.filter(organization_id=org, kind=kind).delete()
    for i, value in enumerate(dict.fromkeys(v.strip() for v in values if v.strip())):
        Option.objects.create(organization_id=org, kind=kind, value=value, order=i)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@org_access(access_view("job_portal"))
def jobportal(request, me):
    org = me.organization_id
    if not Option.objects.filter(organization_id=org).exists():
        for kind, values in DEFAULTS.items():
            set_options(org, kind, values)

    def reply():
        data = state(org)
        if not (can(me, "job_portal.applicants.update") or can(me, "job_portal.export")):
            data["applicants"] = []  # personal and pay details
        data["orgs"], data["orgId"] = getattr(me, "org_choices", []), org
        return Response(data)

    if request.method == "GET":
        return reply()
    d = request.data
    action = d["action"]
    jobs = Job.objects.filter(organization_id=org, is_delete=False)
    apps = Applicant.objects.filter(vacancy__organization_id=org, is_delete=False)

    if action != "job_save":
        need(me, {"job_delete": "job_portal.delete", "app_save": "job_portal.applicants.update",
                  "app_delete": "job_portal.applicants.update"}.get(action, "job_portal.update"))

    if action == "job_save":
        if d.get("id"):
            job = jobs.get(pk=d["id"])
            if "status" in d and d["status"] != job.status:
                need(me, "job_portal.publish")
            if any(k in d for k in JOB if k != "status"):
                need(me, "job_portal.update")
        else:
            need(me, "job_portal.create")
            job = Job(organization_id=org, created_by=me)
            if not can(me, "job_portal.publish"):
                d = {**d, "status": "Draft"}
        fill(job, JOB, d)
    elif action == "job_delete":
        job = jobs.get(pk=d["id"])
        job.is_delete = True
        job.save()
    elif action == "app_save":
        a = apps.get(pk=d["id"]) if d.get("id") else Applicant(vacancy=jobs.get(pk=d["jobId"]))
        if d.get("isEmployee") and d.get("empId"):
            a.employee = User.objects.filter(organization_id=org, user_code=d["empId"], is_delete=False).first()
        elif "isEmployee" in d:
            a.employee = None
        fill(a, APP, d)
    elif action == "app_delete":
        a = apps.get(pk=d["id"])
        a.is_delete = True
        a.save()
    elif action == "options":
        set_options(org, KINDS[d["key"]], d["values"])
    elif action == "dept_rename":
        option = Option.objects.get(organization_id=org, kind="department", value=d["from"], is_delete=False)
        option.value = d["to"]
        option.save()
        jobs.filter(department=d["from"]).update(department=d["to"])
    elif action == "ui":
        s, _ = Settings.objects.get_or_create(organization_id=org)
        for key in ("title", "sub", "theme", "labels"):
            if key in d:
                setattr(s, key, d[key])
        s.full_clean()
        s.save()
    else:
        raise ValidationError("Unknown action.")
    return reply()