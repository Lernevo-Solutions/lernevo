# app/organization.py
"""
Organization APIs (Organizations page). All data comes from the database.

GET    organizations/                    list  (?q=&status=Active|Inactive&page=&page_size=)
POST   organizations/                    create
GET    organizations/<id>/               view
PUT    organizations/<id>/               update (PATCH too)
DELETE organizations/<id>/               soft delete
GET    organizations/<id>/employees/     employee list
POST   organizations/<id>/employees/     add employee

Access
  SUPER_ADMIN / Django superuser : everything
  ADMIN                          : own organization view + update, employees view + add
  HR_MANAGER                     : own organization view, employees view + add
  Others                         : own organization view only
"""
from django.contrib.auth.models import User as AuthUser
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import LeaveRequest, Organization, Role, User
from .permission import effective_permissions

ORG_FIELDS = ("name", "department", "industry", "country", "website", "email", "mobile")
STATUSES = {"active": True, "inactive": False}
EMPLOYMENT_STATUSES = ("Active", "On leave", "Inactive")


# ---------------------------------------------------------------- helpers
def _actor(request):
    """(business user, role name, is super admin)"""
    me = (User.objects.select_related("role", "organization")
          .filter(auth_user=request.user, is_delete=False).first())
    role = me.role.name if me and me.role else ""
    return me, role, request.user.is_superuser or role == "SUPER_ADMIN"


def _can(me, is_super, key, role_default):
    """Permissions tab-la access set pannirundha adhu dhaan; illana role rule."""
    if is_super:
        return True
    keys = effective_permissions(me)
    return role_default if keys is None else key in keys


def _error(message, code=400):
    return Response({"detail": message}, status=code)


def _validation_error(exc):
    errors = exc.message_dict if hasattr(exc, "error_dict") else {"__all__": exc.messages}
    first = next(iter(errors.values()))[0]
    return Response({"detail": first, "errors": errors}, status=400)


def _text(data, key):
    return str(data.get(key) or "").strip()


def _positive_int(value, default):
    try:
        return max(1, int(value))
    except (TypeError, ValueError):
        return default


def _org_queryset():
    return Organization.objects.filter(is_delete=False).annotate(
        employee_count=Count("users", filter=Q(users__is_delete=False))
    )


def _find_org(pk, me, is_super):
    """Other organizations look like 'not found' to non super admins."""
    if not is_super and (not me or me.organization_id != pk):
        return None
    return _org_queryset().filter(pk=pk).first()


def _org_json(org):
    return {
        "id": org.id,
        "name": org.name,
        "department": org.department,
        "industry": org.industry,
        "country": org.country,
        "website": org.website,
        "email": org.email or "",
        "mobile": org.mobile,
        "status": "Active" if org.is_active else "Inactive",
        "employee_count": getattr(org, "employee_count", 0),
        "created_at": org.created_at,
    }


def _apply_org_data(org, data, partial):
    """Copy request data on to the model. Raises ValidationError."""
    for field in ORG_FIELDS:
        if partial and field not in data:
            continue
        value = _text(data, field)
        if field == "website" and value and "://" not in value:
            value = f"https://{value}"
        if field == "email":
            value = value.lower() or None
        setattr(org, field, value)

    if "status" in data:
        status = _text(data, "status").lower()
        if status not in STATUSES:
            raise ValidationError({"status": "Status must be Active or Inactive."})
        org.is_active = STATUSES[status]

    if not org.name:
        raise ValidationError({"name": "Organization name is required."})
    if not org.department:
        raise ValidationError({"department": "Department is required."})

    duplicate = Organization.objects.filter(name__iexact=org.name, is_delete=False)
    if org.pk:
        duplicate = duplicate.exclude(pk=org.pk)
    if duplicate.exists():
        raise ValidationError({"name": "An organization with this name already exists."})


# ---------------------------------------------------------------- organizations
@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def organizations(request):
    me, _, is_super = _actor(request)

    if request.method == "POST":
        if not _can(me, is_super, "organizations.create", False):
            return _error("Only a Super Admin can create organizations.", 403)
        org = Organization()
        try:
            _apply_org_data(org, request.data, partial=False)
            org.save()  # model save() runs full_clean()
        except ValidationError as exc:
            return _validation_error(exc)
        except IntegrityError:
            return _error("Organization name or email already exists.", 409)
        return Response(_org_json(org), status=201)

    qs = _org_queryset()
    if not is_super:
        qs = qs.filter(pk=me.organization_id if me else None)
    total = qs.count()

    search = request.query_params.get("q", "").strip()
    if search:
        qs = qs.filter(name__icontains=search)
    status = request.query_params.get("status", "").strip().lower()
    if status in STATUSES:
        qs = qs.filter(is_active=STATUSES[status])

    page_size = min(_positive_int(request.query_params.get("page_size"), 10), 100)
    count = qs.count()
    pages = max(1, -(-count // page_size))
    page = min(_positive_int(request.query_params.get("page"), 1), pages)
    start = (page - 1) * page_size
    rows = qs.order_by("name", "id")[start:start + page_size]

    return Response({
        "results": [_org_json(o) for o in rows],
        "count": count,   # after search / filter
        "total": total,   # before search / filter
        "page": page,
        "pages": pages,
    })


@api_view(["GET", "PUT", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def organization_detail(request, pk):
    me, role, is_super = _actor(request)
    org = _find_org(pk, me, is_super)
    if not org:
        return _error("Organization not found.", 404)

    if request.method == "GET":
        return Response(_org_json(org))

    if request.method == "DELETE":
        if not _can(me, is_super, "organizations.delete", False):
            return _error("Only a Super Admin can delete organizations.", 403)
        if org.employee_count:
            return _error(
                f"This organization has {org.employee_count} employee(s). "
                "Remove them first, or set the organization to Inactive.", 409)
        org.is_delete = True
        org.is_active = False
        org.deleted_at = timezone.now()
        org.email = None  # email is unique, so free it for reuse
        try:
            org.save()
        except ValidationError as exc:
            return _validation_error(exc)
        return Response(status=204)

    if not _can(me, is_super, "organizations.update", role == "ADMIN"):
        return _error("You do not have permission to edit this organization.", 403)
    new_status = _text(request.data, "status").lower()
    current_status = "active" if org.is_active else "inactive"
    if new_status and new_status != current_status and not _can(me, is_super, "organizations.status.change", False):
        return _error("Only a Super Admin can change the status.", 403)

    try:
        _apply_org_data(org, request.data, partial=request.method == "PATCH")
        org.save()
    except ValidationError as exc:
        return _validation_error(exc)
    except IntegrityError:
        return _error("Organization name or email already exists.", 409)
    return Response(_org_json(org))


# ---------------------------------------------------------------- employees
def _manager_name(user):
    """Team's manager; if the team has none, the team lead."""
    team = user.team
    if not team or team.is_delete:
        return ""
    if team.manager and not team.manager.is_delete:
        return team.manager.name
    lead = team.lead
    if lead and lead.pk != user.pk:
        return lead.auth_user.get_full_name() or lead.auth_user.username
    return ""


def _employee_json(user, on_leave_ids):
    auth = user.auth_user
    if not user.is_active:
        status = "Inactive"
    elif user.id in on_leave_ids or user.custom_fields.get("employment_status") == "On leave":
        status = "On leave"
    else:
        status = "Active"
    return {
        "id": str(user.id),
        "user_code": user.user_code,
        "name": auth.get_full_name() or auth.username,
        "department": user.department,
        "designation": user.designation,
        "email": auth.email,
        "phone": f"{user.country_code or ''} {user.mobile}".strip() if user.mobile else "",
        "manager": _manager_name(user),
        "joined_on": user.joining_date.isoformat() if user.joining_date else "",
        "role": user.role.name if user.role else "",
        "status": status,
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def organization_employees(request, pk):
    me, role, is_super = _actor(request)
    org = _find_org(pk, me, is_super)
    if not org:
        return _error("Organization not found.", 404)
    key = "organizations.employees.view" if request.method == "GET" else "organizations.employees.create"
    if not _can(me, is_super, key, role in ("ADMIN", "HR_MANAGER")):
        return _error("You do not have permission to access employees.", 403)

    if request.method == "GET":
        today = timezone.localdate()
        on_leave_ids = set(LeaveRequest.objects.filter(
            organization=org, status="APPROVED", is_delete=False,
            start_date__lte=today, end_date__gte=today,
        ).values_list("employee_id", flat=True))
        rows = (User.objects.filter(organization=org, is_delete=False)
                .select_related("auth_user", "role", "team__manager", "team__lead__auth_user")
                .order_by("auth_user__first_name", "auth_user__last_name"))
        results = [_employee_json(u, on_leave_ids) for u in rows]
        return Response({"results": results, "count": len(results)})

    if not org.is_active:
        return _error("Cannot add employees to an inactive organization.")

    name = _text(request.data, "name")
    email = _text(request.data, "email").lower()
    department = _text(request.data, "department")
    status = _text(request.data, "status") or "Active"

    if not name or not department or not email:
        return _error("Name, department and email are required.")
    try:
        validate_email(email)
    except ValidationError:
        return _error("Enter a valid email address.")
    if len(email) > 150:  # email is also the username
        return _error("Email can be at most 150 characters.")
    if status not in EMPLOYMENT_STATUSES:
        return _error("Status must be Active, On leave or Inactive.")
    if AuthUser.objects.filter(Q(username__iexact=email) | Q(email__iexact=email)).exists():
        return _error("A user with this email already exists.", 409)

    # Same name (ignoring case and extra spaces) is not allowed within one organization.
    wanted = " ".join(name.split()).casefold()
    for other in User.objects.filter(organization=org, is_delete=False).select_related("auth_user"):
        current = other.auth_user.get_full_name() or other.auth_user.username
        if " ".join(current.split()).casefold() == wanted:
            return _error("An employee with this name already exists in this organization.", 409)

    first_name, _, last_name = " ".join(name.split()).partition(" ")
    try:
        with transaction.atomic():
            auth = AuthUser(
                username=email, email=email,
                first_name=first_name[:150], last_name=last_name.strip()[:150],
                is_active=status != "Inactive",
            )
            auth.set_unusable_password()  # no default / hardcoded password
            auth.save()
            user_role, _ = Role.objects.get_or_create(name="USER")
            user = User(
                auth_user=auth,
                organization=org,
                role=user_role,
                department=department,
                designation=_text(request.data, "designation"),
                is_active=status != "Inactive",
                needs_password_reset=True,
                custom_fields={"employment_status": "On leave"} if status == "On leave" else {},
            )
            user.save()
    except ValidationError as exc:
        return _validation_error(exc)
    except IntegrityError:
        return _error("A user with this email already exists.", 409)
    return Response(_employee_json(user, set()), status=201)