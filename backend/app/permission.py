import re
import uuid

from django.db import transaction
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from .models import (
    AccessLog, Organization, PermissionDefinition, Role, RolePermission,
    User, UserPermissionOverride,
)

MODULES = [
    "organizations", "users", "user_assignments", "job_codes", "scheduler",
    "timesheets", "leave", "payslips", "compliance_documents", "performance",
    "goals", "job_portal", "onboarding", "offboarding", "hr_reports", "settings",
]
KEY_RE = re.compile(r"^[a-z_]+\.\S+$")


def current_user(request):
    return getattr(request.user, "lernevo_user", None)


def role_of(user):
    return user.role.name if user and user.role else ""


def effective_permissions(user):
    """Role permissions + user override. Rendum illana None."""
    if not user or not user.organization_id:
        return None
    role = list(RolePermission.objects.filter(
        organization_id=user.organization_id, role_id=user.role_id, permission__is_active=True,
    ).values_list("permission__permission_key", "is_granted"))
    own = list(UserPermissionOverride.objects.filter(
        organization_id=user.organization_id, user=user, permission__is_active=True,
    ).values_list("permission__permission_key", "is_granted"))
    if not role and not own:
        return None
    merged = {**dict(role), **dict(own)}
    return sorted(key for key, granted in merged.items() if granted)


def access_of(user):
    """access.py and /permissions/me/ rendukkum ore answer."""
    keys = effective_permissions(user)
    return {"managed": keys is not None, "modules": MODULES, "permissions": keys or []}


def clean_keys(keys):
    if not isinstance(keys, list) or not all(isinstance(k, str) for k in keys):
        raise ValidationError({"permissions": "Send permissions as a list of keys."})
    keys = set(keys)
    known = set(PermissionDefinition.objects.filter(is_active=True, permission_key__in=keys)
                .values_list("permission_key", flat=True))
    if keys - known:
        raise ValidationError({"permissions": f"Invalid keys: {sorted(keys - known)[:5]}"})
    return sorted(keys)


def manageable_users(request):
    """Super Admin: ellarum. Admin: thannoda organization mattum."""
    me = current_user(request)
    qs = User.objects.filter(is_delete=False, is_active=True, organization__isnull=False)
    if request.user.is_superuser or role_of(me) == "SUPER_ADMIN":
        return qs
    if role_of(me) == "ADMIN" and me.organization_id:
        return (qs.filter(organization_id=me.organization_id)
                  .exclude(role__name="SUPER_ADMIN").exclude(pk=me.pk))
    raise PermissionDenied("You do not have access to manage permissions.")


def serialize(user):
    auth = user.auth_user
    return {
        "id": str(user.id),
        "employeeId": user.user_code or str(user.id),
        "name": auth.get_full_name() or auth.username,
        "email": auth.email,
        "organization": user.organization.name if user.organization else "",
        "department": user.department or "Unassigned",
        "team": user.team.name if user.team else "",
        "role": user.role.get_name_display() if user.role else "",
        "permissions": effective_permissions(user) or [],
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def permission_people(request):
    users = manageable_users(request).select_related(
        "auth_user", "organization", "team", "role"
    ).order_by("auth_user__first_name", "auth_user__username")
    return Response([serialize(u) for u in users])


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def grant_permissions(request):
    ids = request.data.get("userIds")
    keys = request.data.get("permissions")
    if not isinstance(ids, list) or not ids:
        raise ValidationError({"userIds": "Select at least one user."})
    keys = clean_keys(keys)

    try:
        ids = {uuid.UUID(str(i)) for i in ids}
    except ValueError:
        raise ValidationError({"userIds": "Invalid user id."})

    targets = list(manageable_users(request).filter(pk__in=ids))
    if len(targets) != len(ids):
        raise PermissionDenied("You cannot manage some of the selected users.")

    with transaction.atomic():
        me = current_user(request)
        definitions = list(PermissionDefinition.objects.filter(is_active=True))
        for user in targets:
            old = effective_permissions(user) or []
            UserPermissionOverride.objects.filter(user=user).delete()
            UserPermissionOverride.objects.bulk_create([
                UserPermissionOverride(
                    organization_id=user.organization_id, user=user,
                    permission=d, is_granted=d.permission_key in keys,
                ) for d in definitions
            ])
            if old != keys:
                AccessLog.objects.create(user=user, changed_by=me, old_permissions=old, new_permissions=keys)
    return Response({"updated": len(targets)})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_permissions(request):
    return Response(access_of(current_user(request)))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def role_permissions(request):
    """GET ?organization=<id>&role=MANAGER  |  POST {organization, role, permissions}"""
    data = request.query_params if request.method == "GET" else request.data
    me = current_user(request)
    is_super = request.user.is_superuser or role_of(me) == "SUPER_ADMIN"
    if not is_super and role_of(me) != "ADMIN":
        raise PermissionDenied("You do not have access.")

    org_id, role_name = str(data.get("organization", "")), data.get("role")
    organization = Organization.objects.filter(pk=org_id, is_delete=False).first() if org_id.isdigit() else None
    role = Role.objects.filter(name=role_name).first()
    if not organization or not role:
        raise ValidationError("Organization or role not found.")
    if not is_super and (organization.pk != me.organization_id or role.name in ("ADMIN", "SUPER_ADMIN")):
        raise PermissionDenied("You cannot change this role.")

    rules = RolePermission.objects.filter(organization=organization, role=role)
    if request.method == "POST":
        keys = clean_keys(data.get("permissions"))
        with transaction.atomic():
            rules.delete()
            RolePermission.objects.bulk_create([
                RolePermission(organization=organization, role=role, permission=d,
                               is_granted=d.permission_key in keys)
                for d in PermissionDefinition.objects.filter(is_active=True)
            ])
    return Response({"permissions": sorted(
        rules.filter(is_granted=True, permission__is_active=True)
        .values_list("permission__permission_key", flat=True))})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def access_history(request):
    logs = AccessLog.objects.filter(user__in=manageable_users(request)).select_related(
        "user__auth_user", "changed_by__auth_user")[:100]
    return Response([{
        "user": log.user.auth_user.username,
        "changedBy": log.changed_by.auth_user.username if log.changed_by else "",
        "old": log.old_permissions,
        "new": log.new_permissions,
        "at": log.created_at,
    } for log in logs])


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def sync_catalog(request):
    """Frontend catalog-ai PermissionDefinition table-la save pannum (seed thevai illa)."""
    is_super = request.user.is_superuser or role_of(current_user(request)) == "SUPER_ADMIN"
    if not is_super and role_of(current_user(request)) != "ADMIN":
        raise PermissionDenied("You do not have access to manage permissions.")
    items = request.data.get("items")
    if not isinstance(items, list):
        raise ValidationError({"items": "Send items as a list."})
    save = PermissionDefinition.objects.update_or_create if is_super else PermissionDefinition.objects.get_or_create
    with transaction.atomic():
        for item in items:
            key = str(item.get("key", ""))[:200]
            module = key.split(".")[0]
            if not KEY_RE.match(key) or module not in MODULES:
                raise ValidationError({"items": f"Invalid key: {key}"})
            save(permission_key=key, defaults={
                "module_key": module,
                "module_label": str(item.get("moduleLabel", module))[:150],
                "label": str(item.get("label") or key)[:200],
                "description": str(item.get("description") or ""),
            })
    return Response({"count": len(items)})


def require_access(key):
    """Matha views-la use pannunga: @permission_classes([IsAuthenticated, require_access("users.delete")])"""
    class HasAccess(BasePermission):
        def has_permission(self, request, view):
            keys = effective_permissions(current_user(request))
            # access set pannaadha users: pazhaya behaviour
            return keys is None or key in keys
    return HasAccess