# app/user.py
# User Creation + User Assignment pages ku thevaiyana ella backend logic.
import os
from datetime import datetime

from django.conf import settings
from django.contrib.auth.models import User as AuthUser
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from rest_framework.authentication import TokenAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (JobCode, Organization, Role, RolePermission, SupportAssignment, User,
                     UserAssignment, UserPermissionOverride)

ROLE_LABELS = dict(Role.ROLE_CHOICES)                  # {"HR_MANAGER": "HR Manager", ...}
CREATABLE_ROLES = ["ADMIN", "HR_MANAGER", "MANAGER", "TRAINER", "EMPLOYEE"]
# indha 3 modules kku ulla permission keys
ACCESS_KEYS = {
    *(f"users.{a}" for a in ("view", "create", "update", "delete", "status.change")),
    *(f"user_assignments.{a}" for a in ("view", "create", "update", "delete", "import", "export")),
    *(f"roles.{a}" for a in ("view", "create", "update", "delete", "assignments.manage")),
}
ASSIGNMENT_STATUSES = dict(UserAssignment.STATUS_CHOICES)
FIELD_NAMES = {"mobile": "phone", "user_code": "code", "job_code": "jobCode",
               "start_date": "startDate", "end_date": "endDate", "joining_date": "joiningDate"}


# ------------------------------------------------------------------ permissions
def me(request):
    return User.objects.filter(auth_user=request.user, is_delete=False).select_related("role").first()


def is_super(request):
    user = me(request)
    return request.user.is_superuser or bool(user and user.role and user.role.name == "SUPER_ADMIN")


def is_admin(request):
    user = me(request)
    return is_super(request) or bool(user and user.role and user.role.name == "ADMIN")


def access_keys(request):
    """Super Admin: ellam. Matravanga: Permissions page la kuduthadhu mattum.
    Person ku kuduthadhu > role ku kuduthadhu > (edhuvum set pannala na) Admin ku ellam."""
    if is_super(request):
        return set(ACCESS_KEYS)
    user = me(request)
    if not user or not user.is_active or not user.organization_id:
        return set()
    rows = dict(UserPermissionOverride.objects.filter(
        user=user, organization_id=user.organization_id
    ).values_list("permission__permission_key", "is_granted"))
    if not rows and user.role_id:
        rows = dict(RolePermission.objects.filter(
            role_id=user.role_id, organization_id=user.organization_id
        ).values_list("permission__permission_key", "is_granted"))
    if rows:
        return {key for key, granted in rows.items() if granted and key in ACCESS_KEYS}
    return set(ACCESS_KEYS) if user.role and user.role.name == "ADMIN" else set()


class HasAccess(BasePermission):
    message = "You don't have permission for this action. Ask your administrator."

    def has_permission(self, request, view):
        keys = access_keys(request)
        needed = view.required.get(request.method)
        return needed in keys if needed else bool(keys)


def scope(request, queryset):
    """Super Admin: ella organization um. Admin: avaroda organization mattum."""
    if is_super(request):
        return queryset
    user = me(request)
    if not user or not user.organization_id:
        return queryset.none()
    return queryset.filter(organization_id=user.organization_id)


# ------------------------------------------------------------------ helpers
def fail(field, message):
    raise ValidationError({field: message})


def text(data, key):
    return str(data.get(key) or "").strip()


def parse_date(value, field):
    value = str(value or "").strip()
    if not value:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            pass
    fail(field, "Enter a valid date (YYYY-MM-DD)")


def error_payload(exc):
    if hasattr(exc, "message_dict"):
        errors = {FIELD_NAMES.get(k, k): v[0] for k, v in exc.message_dict.items()}
    else:
        errors = {"detail": exc.messages[0]}
    return {"error": " ".join(errors.values()), "errors": errors}


class BaseView(APIView):
    authentication_classes = [TokenAuthentication]     # api.js "Token <key>" anuppudhu
    permission_classes = [IsAuthenticated, HasAccess]
    required = {}                                      # {"POST": "users.create"}

    def handle_exception(self, exc):
        if isinstance(exc, ValidationError):
            return Response(error_payload(exc), status=400)
        if isinstance(exc, IntegrityError):
            return Response({"error": "This record already exists."}, status=400)
        return super().handle_exception(exc)


def not_found():
    return Response({"error": "Record not found."}, status=404)


def find_organization(request, name):
    org = Organization.objects.filter(name=name, is_delete=False).first()
    if not org:
        fail("organization", "Select a valid organization")
    if not is_super(request):
        user = me(request)
        if not user or user.organization_id != org.id:
            fail("organization", "You can manage only your own organization")
    return org


# ------------------------------------------------------------------ serializers
def user_json(user):
    auth = user.auth_user
    return {
        "id": str(user.id),
        "code": user.user_code or "",
        "name": auth.get_full_name() or auth.username,
        "email": auth.email,
        "phone": user.mobile or "",
        "role": ROLE_LABELS.get(user.role.name, user.role.name) if user.role else "",
        "status": "Active" if user.is_active else "Inactive",
        "organization": user.organization.name if user.organization else "",
        "department": user.department,
        "designation": user.designation,
        "joiningDate": user.joining_date.isoformat() if user.joining_date else "",
        "createdAt": user.created_at.date().isoformat(),
        "customFields": [{"id": k, "label": k, "value": v}
                         for k, v in (user.custom_fields or {}).items() if not k.startswith("_")],
    }


def assignment_json(a):
    auth = a.user.auth_user
    job = a.job_code
    return {
        "id": a.id,
        "userId": str(a.user_id),
        "userName": auth.get_full_name() or auth.username,
        "email": auth.email,
        "organization": a.organization.name,
        "jobCodeId": a.job_code_id or "",
        "jobCode": (job.code or job.title) if job else "",
        "startDate": a.start_date.isoformat() if a.start_date else "",
        "endDate": a.end_date.isoformat() if a.end_date else "",
        "status": ASSIGNMENT_STATUSES.get(a.status, a.status),
    }


def live_users(request):
    qs = User.objects.filter(is_delete=False).select_related("auth_user", "role", "organization")
    return scope(request, qs).order_by("-created_at")


def live_assignments(request):
    qs = UserAssignment.objects.filter(is_delete=False, user__is_delete=False).select_related(
        "user__auth_user", "organization", "job_code")
    return scope(request, qs).order_by("-created_at")


# ------------------------------------------------------------------ dropdown data
class OptionsAPIView(BaseView):
    def get(self, request):
        orgs = Organization.objects.filter(is_delete=False, is_active=True).order_by("name")
        if not is_super(request):
            user = me(request)
            orgs = orgs.filter(pk=user.organization_id if user else None)
        return Response({
            "access": sorted(access_keys(request)),
            "roles": [ROLE_LABELS[r] for r in CREATABLE_ROLES if r != "ADMIN" or is_admin(request)],
            "organizations": [{"name": o.name, "department": o.department} for o in orgs],
            "users": [{"id": str(u.id), "name": u.auth_user.get_full_name() or u.auth_user.username,
                       "email": u.auth_user.email, "organization": u.organization.name}
                      for u in live_users(request).filter(is_active=True, organization__isnull=False)],
            "jobCodes": [{"id": j.id, "label": f"{j.code} - {j.title}" if j.code else j.title,
                          "organization": j.organization.name}
                         for j in JobCode.objects.filter(
                             is_delete=False, is_active=True, organization__in=orgs
                         ).select_related("organization").order_by("title")],
            "statuses": list(ASSIGNMENT_STATUSES.values()),
        })


# ------------------------------------------------------------------ users
def save_user(request, data, user=None):
    creating = user is None
    auth = AuthUser() if creating else user.auth_user

    name, email = text(data, "name"), text(data, "email").lower()
    if not name:
        fail("name", "Name is required")
    try:
        validate_email(email)
    except ValidationError:
        fail("email", "Enter a valid email")
    if len(email) > 150:
        fail("email", "Email is too long")
    others = AuthUser.objects.exclude(pk=auth.pk)
    if others.filter(email__iexact=email).exists() or others.filter(username__iexact=email).exists():
        fail("email", "A user with this email already exists")

    # role (label "HR Manager" or code "HR_MANAGER")
    wanted = text(data, "role")
    role_code = next((c for c, label in ROLE_LABELS.items() if wanted in (c, label)), None)
    current_role = user.role.name if user and user.role else None
    if not role_code or (role_code != current_role and role_code not in CREATABLE_ROLES):
        fail("role", "Select a valid role")
    if role_code == "ADMIN" and role_code != current_role and not is_admin(request):
        fail("role", "Only an Admin can give the Admin role")

    organization = find_organization(request, text(data, "organization"))
    active = text(data, "status") != "Inactive"
    if active != (True if creating else user.is_active) and "users.status.change" not in access_keys(request):
        fail("status", "You don't have permission to change user status")
    if not creating and user.auth_user_id == request.user.id and (not active or role_code != current_role):
        fail("status", "You cannot deactivate yourself or change your own role")

    password = str(data.get("password") or "")
    if creating:
        if len(password) < 8:
            fail("password", "Password must be at least 8 characters")
        try:
            validate_password(password)
        except ValidationError as exc:
            fail("password", exc.messages[0])

    phone = text(data, "phone").replace(" ", "")
    if len(phone) > 15:
        fail("phone", "Phone number is too long")

    custom = data.get("custom_fields") or {}
    if not isinstance(custom, dict):
        fail("customFields", "Invalid extra fields")

    auth.first_name, _, auth.last_name = name.partition(" ")
    auth.first_name, auth.last_name = auth.first_name[:150], auth.last_name[:150]
    # pazhaya account la username vera irundha adha maatha koodadhu (login udaiyum)
    if creating or auth.username.lower() == auth.email.lower():
        auth.username = email
    auth.email = email
    auth.is_active = active
    if creating:
        auth.set_password(password)
    auth.save()

    if creating:
        # signal edhavadhu profile create pannirundha adhaye use pannum
        user = User.objects.filter(auth_user=auth).first() or User(auth_user=auth)
        user.needs_password_reset = True

    org_changed = not creating and user.organization_id != organization.id
    if org_changed:
        user.team = None
        user.shift = None

    code = text(data, "code")
    if not creating and code:
        if User.objects.exclude(pk=user.pk).filter(user_code__iexact=code).exists():
            fail("code", "This User ID is already used")
        user.user_code = code

    user.role, _ = Role.objects.get_or_create(name=role_code)
    user.organization = organization
    user.mobile = phone or None
    user.department = text(data, "department")
    user.designation = text(data, "designation")
    user.joining_date = parse_date(data.get("joiningDate"), "joiningDate")
    hidden = {k: v for k, v in (user.custom_fields or {}).items() if k.startswith("_")}
    user.custom_fields = {**hidden, **{str(k).strip(): str(v).strip()
                                       for k, v in custom.items()
                                       if str(k).strip() and not str(k).startswith("_")}}
    user.is_active = active
    user.save()

    if org_changed:
        UserAssignment.objects.filter(user=user, is_delete=False).exclude(
            organization=organization).update(status="INACTIVE")
    if not active:
        Token.objects.filter(user=auth).delete()
    return user


def send_credentials(user, password):
    # .env la FRONTEND_URL irundha adhu, illana local link
    login_url = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    body = (f"Hi {user.auth_user.get_full_name()},\n\n"
            f"Your account has been created.\n\n"
            f"Email: {user.auth_user.email}\nTemporary password: {password}\n"
            + f"Login: {login_url}/auth?mode=login\n"
            + "\nPlease change the password after your first login.")
    try:
        return send_mail("Your login details", body, settings.DEFAULT_FROM_EMAIL,
                         [user.auth_user.email], fail_silently=False) == 1
    except Exception:
        import logging
        logging.getLogger(__name__).exception("Could not send login email")
        return False


def locked(request, user):
    """Super Admin account: Super Admin mattum. Admin account: Admin / Super Admin mattum."""
    role = user.role.name if user.role else None
    if user.auth_user.is_superuser or role == "SUPER_ADMIN":
        return not is_super(request)
    return role == "ADMIN" and not is_admin(request)


class UserListCreateAPIView(BaseView):
    required = {"GET": "users.view", "POST": "users.create"}

    def get(self, request):
        return Response([user_json(u) for u in live_users(request)])

    def post(self, request):
        with transaction.atomic():
            user = save_user(request, request.data)
        sent = (send_credentials(user, request.data["password"])
                if request.data.get("send_email") is True else False)
        return Response({**user_json(user), "email_sent": sent}, status=201)


class UserDetailAPIView(BaseView):
    required = {"PUT": "users.update", "DELETE": "users.delete"}

    def put(self, request, pk):
        user = live_users(request).filter(pk=pk).first()
        if not user:
            return not_found()
        if locked(request, user):
            return Response({"error": "You cannot edit this account."}, status=403)
        with transaction.atomic():
            user = save_user(request, request.data, user)
        return Response(user_json(user))

    def delete(self, request, pk):
        user = live_users(request).filter(pk=pk).first()
        if not user:
            return not_found()
        if locked(request, user) or user.auth_user_id == request.user.id:
            return Response({"error": "You cannot delete this account."}, status=403)
        with transaction.atomic():
            auth = user.auth_user
            # soft delete: history irukkum, andha email ah marubadi use pannalam
            user.custom_fields = {**(user.custom_fields or {}), "_deleted_email": auth.email}
            auth.username = auth.email = f"deleted.{user.id.hex}@invalid.local"
            auth.is_active = False
            auth.save()
            User.objects.filter(pk=user.pk).update(
                is_delete=True, is_active=False, custom_fields=user.custom_fields)
            UserAssignment.objects.filter(user=user).update(is_delete=True)
            SupportAssignment.objects.filter(user=user).update(is_delete=True)
            Token.objects.filter(user=auth).delete()
        return Response(status=204)


# ------------------------------------------------------------------ assignments
def save_assignment(request, data, assignment=None):
    assignment = assignment or UserAssignment()
    user = live_users(request).filter(pk=text(data, "userId") or None).first()
    if not user or not user.organization_id:
        fail("userId", "Select a user")

    job = None
    job_id = text(data, "jobCodeId")
    if job_id:
        if job_id.isdigit():
            job = JobCode.objects.filter(pk=job_id, is_delete=False,
                                         organization_id=user.organization_id).first()
        if not job:
            fail("jobCode", "Select a job code from this user's organization")

    status = (text(data, "status") or "Active").upper()
    if status not in ASSIGNMENT_STATUSES:
        fail("status", "Status must be Active, Pending or Inactive")

    assignment.user = user
    assignment.organization = user.organization
    assignment.job_code = job
    assignment.status = status
    assignment.start_date = parse_date(data.get("startDate"), "startDate")
    if "endDate" in data:
        assignment.end_date = parse_date(data.get("endDate"), "endDate")
    assignment.save()          # model clean() duplicate / date check pannum
    return assignment


class AssignmentListCreateAPIView(BaseView):
    required = {"GET": "user_assignments.view", "POST": "user_assignments.create"}

    def get(self, request):
        return Response([assignment_json(a) for a in live_assignments(request)])

    def post(self, request):
        return Response(assignment_json(save_assignment(request, request.data)), status=201)


class AssignmentDetailAPIView(BaseView):
    required = {"PUT": "user_assignments.update", "DELETE": "user_assignments.delete"}

    def put(self, request, pk):
        assignment = live_assignments(request).filter(pk=pk).first()
        if not assignment:
            return not_found()
        return Response(assignment_json(save_assignment(request, request.data, assignment)))

    def delete(self, request, pk):
        if not live_assignments(request).filter(pk=pk).update(is_delete=True):
            return not_found()
        return Response(status=204)


class AssignmentImportAPIView(BaseView):
    """Excel rows: add / update mattum pannum, pazhaya data va delete pannaadhu."""
    required = {"POST": "user_assignments.import"}


    def post(self, request):
        rows = request.data.get("rows")
        if not isinstance(rows, list) or not rows or len(rows) > 1000:
            return Response({"error": "Send between 1 and 1000 rows."}, status=400)

        created, updated, errors = 0, 0, []
        for number, row in enumerate(rows, start=2):      # Excel row 1 = header
            try:
                with transaction.atomic():
                    if not isinstance(row, dict):
                        fail("row", "Invalid row")
                    email = text(row, "email")
                    user = live_users(request).filter(auth_user__email__iexact=email).first() if email else None
                    if not user or not user.organization:
                        fail("email", f"No user found for '{email}'")
                    org_name = text(row, "organization")
                    if org_name and org_name.lower() != user.organization.name.lower():
                        fail("organization", "User does not belong to this organization")

                    job = None
                    wanted = text(row, "jobCode")
                    if wanted:
                        jobs = JobCode.objects.filter(organization=user.organization, is_delete=False)
                        job = jobs.filter(code__iexact=wanted).first() or jobs.filter(title__iexact=wanted).first()
                        if not job:
                            fail("jobCode", f"Job code '{wanted}' not found")

                    old = UserAssignment.objects.filter(user=user, job_code=job, is_delete=False,
                                                        organization=user.organization).first()
                    data = {"userId": str(user.id), "jobCodeId": job.id if job else "",
                            "status": text(row, "status"), "startDate": row.get("startDate")}
                    # empty cell irundha pazhaya value va vechukkum
                    if old:
                        data["status"] = data["status"] or old.status
                        data["startDate"] = data["startDate"] or (old.start_date and old.start_date.isoformat())
                    if row.get("endDate"):
                        data["endDate"] = row["endDate"]
                    save_assignment(request, data, old)
                    updated += bool(old)
                    created += not old
            except ValidationError as exc:
                errors.append(f"Row {number}: {error_payload(exc)['error']}")

        return Response({"created": created, "updated": updated, "errors": errors})