# app/jobcode.py
# Job Code page ku backend logic. Permission, error handling user.py la irundhu varudhu.
from django.db import transaction
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import JobCode, UserAssignment
from .permission import current_user, effective_permissions
from .user import BaseView, fail, find_organization, not_found, scope, text

CATEGORIES = [value for value, _ in JobCode._meta.get_field("category").choices]


def check_access(request, key):
    keys = effective_permissions(current_user(request))
    # None = Permissions page-la set pannaadha user: pazhaya behaviour
    if keys is not None and key not in keys:
        raise PermissionDenied("Indha action panna ungalukku permission illa.")


def job_json(job):
    return {
        "id": job.id,
        "title": job.title,
        "department": job.department,
        "description": job.description,
        "organization": job.organization.name if job.organization else "",
        "category": job.category,
        "status": "Inactive" if job.status == "INACTIVE" else "Active",
    }


def live_jobs(request):
    qs = JobCode.objects.filter(is_delete=False).select_related("organization")
    return scope(request, qs).order_by("-created_at")


def in_use(job):
    return UserAssignment.objects.filter(
        job_code=job, is_delete=False, status__in=["ACTIVE", "PENDING"]).exists()


def save_job(request, data, job=None):
    check_access(request, "job_codes.update" if job else "job_codes.create")
    was_inactive = bool(job) and job.status == "INACTIVE"
    if (text(data, "status") == "Inactive") != was_inactive:
        check_access(request, "job_codes.status.change")
    job = job or JobCode()
    title = text(data, "title")
    if not title:
        fail("title", "Job title is required")
    organization = find_organization(request, text(data, "organization"))

    category = text(data, "category") or "Primary"
    if category not in CATEGORIES:
        fail("category", "Select a valid category")

    if JobCode.objects.filter(organization=organization, title__iexact=title,
                              is_delete=False).exclude(pk=job.pk).exists():
        fail("title", "This job title already exists in the organization")

    if job.pk and job.organization_id != organization.id and in_use(job):
        fail("organization", "Users are assigned to this job code, so the organization cannot change")

    job.title = title
    job.organization = organization
    job.department = text(data, "department")
    job.description = text(data, "description")
    job.category = category
    job.is_active = text(data, "status") != "Inactive"   # model save() status ah set pannum
    if job.is_active and job.status != "ON_TRACK":
        job.status = "ACTIVE"
    job.save()
    return job


class JobCodeListCreateAPIView(BaseView):
    required = {"GET": "job_codes.view", "POST": "job_codes.create"}

    def get(self, request):
        return Response([job_json(j) for j in live_jobs(request)])

    def post(self, request):
        return Response(job_json(save_job(request, request.data)), status=201)


class JobCodeDetailAPIView(BaseView):
    def put(self, request, pk):
        job = live_jobs(request).filter(pk=pk).first()
        if not job:
            return not_found()
        return Response(job_json(save_job(request, request.data, job)))

    def delete(self, request, pk):
        check_access(request, "job_codes.delete")
        with transaction.atomic():
            job = live_jobs(request).filter(pk=pk).first()
            if not job:
                return not_found()
            if in_use(job):
                return Response(
                    {"error": "Users are assigned to this job code. Remove those assignments first."},
                    status=400)
            JobCode.objects.filter(pk=job.pk).update(is_delete=True)     # soft delete
        return Response(status=204)
