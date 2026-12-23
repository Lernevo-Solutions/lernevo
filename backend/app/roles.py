# app/roles.py
# User Assignments -> Roles tab backend
from django.db import transaction
from rest_framework.response import Response

from .models import CustomRole, Organization, SupportAssignment
from .user import (ROLE_LABELS, BaseView, access_keys, fail, find_organization, is_super,
                   live_users, me, not_found, text)

SYSTEM_KEYS = ("system-super", "system-org", "system-manager", "system-employee")


def own_orgs(request):
    orgs = Organization.objects.filter(is_delete=False, is_active=True).order_by("name")
    if is_super(request):
        return orgs
    user = me(request)
    return orgs.filter(pk=user.organization_id if user else None)


def scoped(request, model):
    return model.objects.filter(is_delete=False, organization__in=own_orgs(request))


def role_json(r):
    return {"id": str(r.id), "name": r.name, "description": r.description, "category": r.category,
            "parentId": r.parent_key, "responsibilities": r.responsibilities, "permissions": r.permissions}


def assignment_json(a):
    return {"id": a.id, "roleId": a.role_key, "employeeId": str(a.user_id),
            "responsibility": a.responsibility, "assignedAt": a.assigned_at.isoformat(), "status": "Active"}


def save_role(data, organization, role=None):
    role = role or CustomRole(organization=organization)
    name = text(data, "name")
    if not name or len(name) > 100:
        fail("name", "Enter a role name (max 100 characters)")
    if CustomRole.objects.filter(organization=organization, is_delete=False,
                                 name__iexact=name).exclude(pk=role.pk).exists():
        fail("name", "A role with that name already exists")

    parent = text(data, "parentId") or "system-org"
    roles = {str(r.id): r for r in CustomRole.objects.filter(organization=organization, is_delete=False)}
    if parent not in SYSTEM_KEYS and parent not in roles:
        fail("parentId", "Select a valid reporting role")
    node, seen = parent, set()
    while node in roles and node not in seen:
        if role.pk and node == str(role.pk):
            fail("parentId", "That reporting line would create a circular hierarchy")
        seen.add(node)
        node = roles[node].parent_key

    duties = data.get("responsibilities") or []
    permissions = data.get("permissions") or {}
    if not isinstance(duties, list) or not isinstance(permissions, dict):
        fail("detail", "Invalid role data")

    role.name, role.parent_key = name, parent
    role.description = text(data, "description")
    role.category = text(data, "category")[:100] or "General"
    role.responsibilities = [str(d).strip() for d in duties if str(d).strip()]
    role.permissions = permissions
    role.save()
    return role


class RoleListCreateAPIView(BaseView):
    required = {"GET": "roles.view", "POST": "roles.create"}

    def get(self, request):
        orgs = list(own_orgs(request))
        wanted = request.query_params.get("organization")
        org = next((o for o in orgs if o.name == wanted), orgs[0] if orgs else None)
        people = live_users(request).filter(organization=org, is_active=True) if org else []
        return Response({
            "access": sorted(access_keys(request)),
            "organizations": [{"id": o.id, "name": o.name} for o in orgs],
            "organization": org.name if org else "",
            "roles": [role_json(r) for r in CustomRole.objects.filter(organization=org, is_delete=False)],
            "assignments": [assignment_json(a) for a in SupportAssignment.objects.filter(
                organization=org, is_delete=False, user__is_active=True, user__is_delete=False)],
            "employees": [{
                "id": str(u.id),
                "name": u.auth_user.get_full_name() or u.auth_user.username,
                "role": ROLE_LABELS.get(u.role.name, u.role.name) if u.role else "",
                "designation": u.designation or (ROLE_LABELS.get(u.role.name, "") if u.role else ""),
                "department": u.department or "General",
            } for u in people],
        })

    def post(self, request):
        organization = find_organization(request, text(request.data, "organization"))
        return Response(role_json(save_role(request.data, organization)), status=201)


class RoleDetailAPIView(BaseView):
    required = {"PUT": "roles.update", "DELETE": "roles.delete"}

    def put(self, request, pk):
        role = scoped(request, CustomRole).filter(pk=pk).first()
        if not role:
            return not_found()
        return Response(role_json(save_role(request.data, role.organization, role)))

    def delete(self, request, pk):
        role = scoped(request, CustomRole).filter(pk=pk).first()
        if not role:
            return not_found()
        if SupportAssignment.objects.filter(role_key=str(role.pk), is_delete=False,
                                            organization=role.organization, user__is_delete=False,
                                            user__is_active=True).exists():
            return Response({"error": "Remove the support assignments before deleting this role."}, status=400)
        with transaction.atomic():
            CustomRole.objects.filter(organization=role.organization,
                                      parent_key=str(role.pk)).update(parent_key="system-org")
            SupportAssignment.objects.filter(role_key=str(role.pk),
                                             organization=role.organization).update(is_delete=True)
            role.is_delete = True
            role.save()
        return Response(status=204)


class SupportAssignmentCreateAPIView(BaseView):
    required = {"POST": "roles.assignments.manage"}

    def post(self, request):
        organization = find_organization(request, text(request.data, "organization"))
        key = text(request.data, "roleId")
        if key not in SYSTEM_KEYS and not (key.isdigit() and CustomRole.objects.filter(
                pk=key, organization=organization, is_delete=False).exists()):
            fail("roleId", "Select a valid role")
        responsibility = text(request.data, "responsibility")[:150]
        if not responsibility:
            fail("responsibility", "Enter a responsibility")
        ids = request.data.get("userIds")
        if not isinstance(ids, list) or not ids:
            fail("userIds", "Select at least one employee")
        users = list(live_users(request).filter(organization=organization, is_active=True, pk__in=ids))
        if len(users) != len(set(ids)):
            fail("userIds", "Some employees are not in this organization")
        with transaction.atomic():
            made = [SupportAssignment.objects.get_or_create(
                organization=organization, role_key=key, user=u, is_delete=False,
                defaults={"responsibility": responsibility})[0] for u in users]
        return Response([assignment_json(a) for a in made], status=201)


class SupportAssignmentDetailAPIView(BaseView):
    required = {"PUT": "roles.assignments.manage", "DELETE": "roles.assignments.manage"}

    def put(self, request, pk):
        item = scoped(request, SupportAssignment).filter(pk=pk).first()
        if not item:
            return not_found()
        responsibility = text(request.data, "responsibility")[:150]
        if not responsibility:
            fail("responsibility", "Responsibility can't be empty")
        item.responsibility = responsibility
        item.save()
        return Response(assignment_json(item))

    def delete(self, request, pk):
        if not scoped(request, SupportAssignment).filter(pk=pk).update(is_delete=True):
            return not_found()
        return Response(status=204)