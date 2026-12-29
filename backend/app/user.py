# app/user.py
# User Creation + User Assignment pages ku thevaiyana ella backend logic.
import os
import re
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

from .models import (JobCode, Organization, Role, RolePermission, SupportAssignment, Team, TeamManager, User,
                     UserAssignment, UserPermissionOverride)

ROLE_LABELS = dict(Role.ROLE_CHOICES)                  # {"HR_MANAGER": "HR Manager", ...}
TEAM_HANDLER_ROLES = ["MANAGER", "HR_MANAGER"]     # pala teams paakura roles
CREATABLE_ROLES = ["ADMIN", "HR_MANAGER", "MANAGER", "TRAINER", "USER"]
# indha 3 modules kku ulla permission keys
ACCESS_KEYS = {
    *(f"users.{a}" for a in ("view", "create", "update", "delete", "status.change")),
    *(f"user_assignments.{a}" for a in ("view", "create", "update", "delete", "import", "export")),
    *(f"job_codes.{a}" for a in ("view", "create", "update", "delete", "status.change")),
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
COUNTRY_CODES = ["+971", "+91", "+44", "+65", "+61", "+49", "+33", "+81", "+27", "+64", "+1"]


# phone number digits (min, max): country code um munnadi varra 0 um illama
PHONE_LENGTHS = {
    "+91": (10, 10), "+1": (10, 10), "+44": (10, 10), "+971": (9, 9), "+65": (8, 8), "+61": (9, 9),
    "+49": (10, 11), "+33": (9, 9), "+81": (9, 10), "+27": (9, 9), "+64": (8, 10),
}


def split_phone(user):
    """Pazhaya data la number koodave code irundhaalum pirichu kudukkum."""
    number = user.mobile or ""
    for code in COUNTRY_CODES:
        if number.startswith(code):
            return code, number[len(code):]
    return user.country_code or "+91", number


def handled_teams(user):
    """Manager / HR paakura teams. custom_fields["_team_ids"] la irukku (migration thevai illa)."""
    fields = user.custom_fields or {}
    ids, manager_id = fields.get("_team_ids") or [], fields.get("_manager_id")
    if not user.organization:
        return []
    live = [t for t in user.organization.teams.all() if not t.is_delete]
    if manager_id:      # Scheduler la maathinaalum inga adhe theriyum
        return [t for t in live if t.manager_id == manager_id]
    return [t for t in live if t.id in ids]


def sync_scheduler_manager(user, name, teams):
    """Role = Manager user ah Scheduler oda TeamManager + Team.manager la serkkum.
    teams khaali na (role maariduchu / inactive / delete) Scheduler la irundhu eduthudum."""
    fields = dict(user.custom_fields or {})
    old = TeamManager.objects.filter(pk=fields.pop("_manager_id", None), is_delete=False).first()
    manager = None
    if teams:
        name = name[:40].strip()
        same_org = old if old and old.organization_id == user.organization_id else None
        manager = TeamManager.objects.filter(
            organization=user.organization, name__iexact=name, is_delete=False).first() or same_org
        manager = manager or TeamManager(organization=user.organization)
        manager.name = name
        manager.save()
        Team.objects.filter(manager=manager).exclude(pk__in=[t.pk for t in teams]).update(manager=None)
        Team.objects.filter(pk__in=[t.pk for t in teams]).update(manager=manager)
        fields["_manager_id"] = manager.pk
    if old and (not manager or old.pk != manager.pk):
        Team.objects.filter(manager=old).update(manager=None)
        old.is_delete = True
        old.save()
    user.custom_fields = fields
    User.objects.filter(pk=user.pk).update(custom_fields=fields)


def user_json(user):
    auth = user.auth_user
    country_code, phone = split_phone(user)
    return {
        "id": str(user.id),
        "code": user.user_code or "",
        "name": auth.get_full_name() or auth.username,
        "email": auth.email,
        "teamId": user.team_id if user.team and not user.team.is_delete else "",
        "team": user.team.name if user.team and not user.team.is_delete else "",
        "managedTeamIds": [t.id for t in handled_teams(user)],
        "managedTeams": [t.name for t in handled_teams(user)],
        "countryCode": country_code,
        "phone": phone,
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
    qs = User.objects.filter(is_delete=False).select_related(
        "auth_user", "role", "organization", "team").prefetch_related("organization__teams")
    return scope(request, qs).order_by("-created_at")


def listed_users(request):
    """Lists la kaatra users: Super Admin accounts varaadhu."""
    return live_users(request).exclude(role__name="SUPER_ADMIN").exclude(auth_user__is_superuser=True)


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
                      for u in listed_users(request).filter(is_active=True, organization__isnull=False)],
            "jobCodes": [{"id": j.id, "label": f"{j.code} - {j.title}" if j.code else j.title,
                          "organization": j.organization.name}
                         for j in JobCode.objects.filter(
                             is_delete=False, is_active=True, organization__in=orgs
                         ).select_related("organization").order_by("title")],
            "statuses": list(ASSIGNMENT_STATUSES.values()),
            "teams": [{"id": t.id, "name": t.name, "organization": t.organization.name}
                      for t in Team.objects.filter(is_delete=False, organization__in=orgs)
                      .select_related("organization").order_by("name")],
        })


# ------------------------------------------------------------------ users
def save_user(request, data, user=None):
    creating = user is None
    auth = AuthUser() if creating else user.auth_user

    name, email = " ".join(text(data, "name").split()), text(data, "email").lower()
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
    # same organization la same name irukka koodadhu (edit la name / org maarina mattum check)
    wanted_name = name.casefold()
    old_name = "" if creating else " ".join(auth.get_full_name().split()).casefold()
    if creating or wanted_name != old_name or user.organization_id != organization.id:
        others_in_org = User.objects.filter(organization=organization, is_delete=False)
        if not creating:
            others_in_org = others_in_org.exclude(pk=user.pk)
        for other in others_in_org.select_related("auth_user"):
            other_name = other.auth_user.get_full_name() or other.auth_user.username
            if " ".join(other_name.split()).casefold() == wanted_name:
                fail("name", "A user with this name already exists in this organization")

    active = text(data, "status") != "Inactive"
    if active != (True if creating else user.is_active) and "users.status.change" not in access_keys(request):
        fail("status", "You don't have permission to change user status")
    if not creating and user.auth_user_id == request.user.id and (not active or role_code != current_role):
        fail("status", "You cannot deactivate yourself or change your own role")

    # User: oru team la member. Manager / HR Manager: avanga paakura teams
    org_teams = {str(t.id): t for t in Team.objects.filter(organization=organization, is_delete=False)}
    team_id = text(data, "teamId")
    if team_id and team_id not in org_teams:
        fail("teamId", "Select a team from this organization")
    handled = data.get("managedTeamIds") or []
    if not isinstance(handled, list) or any(str(i) not in org_teams for i in handled):
        fail("managedTeamIds", "Select teams from this organization")
    if role_code not in TEAM_HANDLER_ROLES:
        handled = []
    elif org_teams and not handled:
        fail("managedTeamIds", "Select at least one team for this role")

    password = str(data.get("password") or "")
    if creating:
        if len(password) < 8:
            fail("password", "Password must be at least 8 characters")
        try:
            validate_password(password)
        except ValidationError as exc:
            fail("password", exc.messages[0])

    country_code = text(data, "countryCode") or "+91"
    if not re.fullmatch(r"\+\d{1,4}", country_code):
        fail("countryCode", "Select a valid country code")
    phone = re.sub(r"[\s()-]", "", text(data, "phone"))
    if phone.startswith(country_code):
        phone = phone[len(country_code):]
    low, high = PHONE_LENGTHS.get(country_code, (4, 15))
    if phone and not (re.fullmatch(r"[1-9]\d*", phone) and low <= len(phone) <= high):
        length = str(high) if low == high else f"{low} to {high}"
        fail("phone", f"Enter {length} digits for {country_code} (without the leading 0)")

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
    user.country_code = country_code
    user.mobile = phone or None
    user.department = text(data, "department")
    user.designation = text(data, "designation")
    user.joining_date = parse_date(data.get("joiningDate"), "joiningDate")
    hidden = {k: v for k, v in (user.custom_fields or {}).items() if k.startswith("_")}
    hidden["_team_ids"] = [org_teams[str(i)].id for i in handled]
    user.custom_fields = {**hidden, **{str(k).strip(): str(v).strip()
                                       for k, v in custom.items()
                                       if str(k).strip() and not str(k).startswith("_")}}
    user.is_active = active
    if role_code == "USER" or role_code == "EMPLOYEE":
        user.team = org_teams.get(team_id)
    user.save()
    is_manager = active and role_code == "MANAGER"
    sync_scheduler_manager(user, name, [org_teams[str(i)] for i in handled] if is_manager else [])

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
        return Response([user_json(u) for u in listed_users(request)])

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
            sync_scheduler_manager(user, "", [])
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


class AssignmentJobCodesAPIView(BaseView):
    required = {"GET": "user_assignments.view"}

    def get(self, request):
        try:
            user = live_users(request).filter(pk=request.query_params.get("userId", "")).first()
        except (ValidationError, ValueError):
            user = None
        if not user or not user.organization_id:
            fail("userId", "Select a user with an organization")

        jobs = list(JobCode.objects.filter(
            organization_id=user.organization_id, is_delete=False, is_active=True
        ).order_by("title"))
        # Allow an existing assignment to retain its deactivated code while editing.
        assignment_id = request.query_params.get("assignmentId", "")
        if assignment_id.isdigit():
            current_job_id = live_assignments(request).filter(
                pk=assignment_id, user=user, organization_id=user.organization_id
            ).values_list("job_code_id", flat=True).first()
            if current_job_id and all(job.id != current_job_id for job in jobs):
                current_job = JobCode.objects.filter(
                    pk=current_job_id, organization_id=user.organization_id, is_delete=False
                ).first()
                if current_job:
                    jobs.append(current_job)

        preferred = UserAssignment.objects.filter(
            user=user, organization_id=user.organization_id, job_code_id__in=[j.id for j in jobs],
            is_delete=False, status__in=["ACTIVE", "PENDING"]
        ).order_by("status", "-created_at", "-id").values_list("job_code_id", flat=True).first()
        return Response({
            "organization": user.organization.name,
            "jobCodes": [{"id": j.id, "label": f"{j.code} - {j.title}" if j.code else j.title} for j in jobs],
            "preferredJobCodeId": preferred,
        })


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
