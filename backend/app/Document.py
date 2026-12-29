from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ComplianceDocument as Doc, User
from .GoalsReview import name_of
from .LeavePermission import org_safe
from .Onboarding import HR_ROLES


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@org_safe
def documents(request, me, _manager):
    org = me.organization_id
    is_hr = me.is_super or bool(me.role and me.role.name in HR_ROLES)
    people = User.objects.filter(organization_id=org, is_delete=False).select_related("auth_user", "team")
    if not is_hr:
        people = people.filter(pk=me.pk)

    if request.method == "POST":
        person = people.get(user_code=request.data.get("employeeId") or me.user_code)
        f = request.FILES["file"]
        doc = Doc(employee=person, uploaded_by=me, file=f, document_name=f.name[:255],
                  document_type=request.data["type"].strip()[:150])
        if request.data.get("date"):
            day = timezone.datetime.strptime(request.data["date"], "%Y-%m-%d")
            doc.uploaded_at = timezone.make_aware(day.replace(hour=12))
        doc.save()

    docs = Doc.objects.filter(employee__in=people, is_delete=False).select_related("employee").order_by("-uploaded_at")
    return Response({
        "me": me.user_code,
        "orgs": me.org_choices,
        "orgId": me.organization_id,
        "employees": [{"id": u.user_code, "name": name_of(u), "email": u.auth_user.email,
                       "team": u.team.name if u.team else (u.department or "Unassigned")} for u in people],
        "documents": [{"id": d.id, "refNumber": d.reference_number, "employeeId": d.employee.user_code,
                       "type": d.document_type, "name": d.document_name, "date": d.uploaded_at,
                       "size": d.file_size, "dataUrl": request.build_absolute_uri(d.file.url) if d.file else ""}
                      for d in docs],
    })