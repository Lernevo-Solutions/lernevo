from functools import wraps
from io import BytesIO

from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.core.files.base import ContentFile
from django.core.mail import EmailMessage, get_connection
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from django.utils import timezone
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (Organization, PaySlip, PayslipTemplate, PayslipType, PayslipTypeAssignment as Assignment,
                     PaySlipRemark as Remark, Team, User)
from .GoalsReview import safe, name_of
from .Onboarding import HR_ROLES


# Super Admin-ku organization illa: ?org=<id> (illana first active org) use pannum.
# Matha users-ku pazhaya decorator (safe / access_view) apdiye odum.
def org_access(normal, *extra):
    def decorate(view):
        others = normal(view)

        def fail(message, code=400):
            return Response({"detail": message}, status=code)

        @wraps(view)
        def wrapper(request, *args, **kwargs):
            me = (User.objects.select_related("auth_user", "role", "team")
                  .filter(auth_user=request.user, is_delete=False).first())
            if not me or not (request.user.is_superuser or (me.role and me.role.name == "SUPER_ADMIN")):
                return others(request, *args, **kwargs)
            orgs = Organization.objects.filter(is_delete=False, is_active=True).order_by("name", "id")
            me.org_choices = [{"id": o.pk, "name": o.name} for o in orgs]
            ids = [o["id"] for o in me.org_choices]
            if not ids:
                return fail("Create an organization first.")
            wanted = request.query_params.get("org", "")
            # memory-la mattum; me.save() panna koodadhu
            me.organization_id = next((i for i in ids if str(i) == wanted), ids[0])
            me.team, me.is_super = None, True
            try:
                return view(request, me, *extra)
            except PermissionError:
                return fail("You do not have permission to do this.", 403)
            except ObjectDoesNotExist:
                return fail("Record not found.", 404)
            except ValidationError as exc:
                return fail(exc.messages[0])
            except IntegrityError:
                return fail("This record already exists.", 409)
            except (KeyError, ValueError, ArithmeticError):
                return fail("Invalid or missing data.")
        return wrapper
    return decorate


def granted_keys(me):
    """Permissions given to this person. TODO: read them from access.py."""
    return set()


def can(me, key):
    if getattr(me, "is_super", False):
        return True
    return bool(me.role and me.role.name in HR_ROLES) or key in granted_keys(me)


# action -> permission needed
NEEDS = {"save_slip": "edit", "add_remark": "edit", "delete_remark": "edit", "reopen": "edit",
         "approve": "approve", "generate": "generate", "email": "email",
         "save_template": "manage", "save_team": "manage", "delete_team": "manage",
         "save_employee": "manage"}


def item(key, name, kind="fixed", base=""):
    return {"id": key, "name": name, "type": kind, "amount": 0, "percent": 0, "baseId": base,
            "baseName": "", "baseValue": 0, "quantity": 0, "rate": 0}


# Starting structure only. All amounts are 0: HR enters the real values.
PF, PT = item("pf", "Employee PF", "percent", "basic"), item("pt", "Professional Tax")
BASIC = item("basic", "Basic Salary")
DEFAULTS = [
    ("Fixed Pay", [BASIC, item("hra", "HRA", "percent", "basic"), item("special", "Special Allowance")], [PF, PT]),
    ("Monthly Pay", [BASIC, item("allowance", "Monthly Allowances")], [PF, PT]),
    ("Hourly Pay", [item("regular", "Regular Pay", "quantity"), item("overtime", "Overtime Pay", "quantity")], [PT]),
    ("Daily Wage", [item("wages", "Gross Wages", "quantity")], [PT]),
    ("Weekly Pay", [item("weekly", "Weekly Pay", "quantity")], [PT]),
    ("Project Based", [item("project", "Project Payment")], [item("withholding", "Withholding", "percent", "project")]),
    ("Commission Based", [BASIC, item("commission", "Sales Commission", "percent")], [PT]),
    ("Internship", [item("stipend", "Stipend", "quantity")], []),
]


def clean_items(items):
    out = []
    for raw in items or []:
        x = {**item("", ""), **raw}
        x["name"] = str(x["name"]).strip()[:100]
        if not x["name"] or x["type"] not in ("fixed", "percent", "quantity"):
            raise ValidationError("Every component needs a name and a calculation type.")
        for k in ("amount", "percent", "baseValue", "quantity", "rate"):
            x[k] = float(x[k] or 0)
            if not 0 <= x[k] < 10**8:
                raise ValidationError(f"{x['name']}: enter a valid non-negative number.")
        if x["percent"] > 100:
            raise ValidationError(f"{x['name']}: percentage cannot exceed 100.")
        out.append(x)
    return out


def value_of(x, earnings, seen=()):
    if x["type"] == "quantity":
        return x["quantity"] * x["rate"]
    if x["type"] == "percent":
        base = next((e for e in earnings if e["id"] == x["baseId"]), None)
        if base and base["id"] in seen + (x["id"],):
            raise ValidationError("Circular percentage rule.")
        return (value_of(base, earnings, seen + (x["id"],)) if base else x["baseValue"]) * x["percent"] / 100
    return x["amount"]


def with_values(items, earnings):
    return [{**x, "value": round(value_of(x, earnings), 2)} for x in items]


def totals(r):
    earnings = with_values(r.earnings, r.earnings)
    deductions = with_values(r.deductions, r.earnings)
    gross = round(sum(x["value"] for x in earnings), 2)
    less = round(sum(x["value"] for x in deductions), 2)
    return earnings, deductions, gross, less, round(gross - less, 2)


def assigned_template(u):
    a = Assignment.objects.filter(employee=u).first()
    if a:
        return a.template, "Individual override"
    a = Assignment.objects.filter(team_id=u.team_id).first() if u.team_id else None
    return (a.template, "Inherited from team") if a else (None, "Not assigned")


def record(u, year, month):
    """Saved payslip of this month, or an unsaved draft of it."""
    r = PaySlip.objects.filter(user=u, salary_year=year, salary_month=month).first()
    r = r or PaySlip(user=u, salary_year=year, salary_month=month)
    template, source = assigned_template(u)
    if r.status == "PENDING" and (not r.pk or r.template_id != (template and template.pk)):
        # carry this employee's last salary structure forward, else start from the template
        last = PaySlip.objects.filter(user=u, template=template, status="GENERATED").order_by(
            "-salary_year", "-salary_month").first() if template else None
        src = last or template
        r.template, r.approval_status = template, "Pending approval"
        r.earnings, r.deductions = (src.earnings, src.deductions) if src else ([], [])
    return r, source


def person_row(u, year, month):
    r, source = record(u, year, month)
    earnings, deductions, gross, less, net = totals(r)
    return {
        "userId": str(u.pk), "code": u.user_code, "name": name_of(u), "email": u.auth_user.email,
        "department": u.department, "designation": u.designation, "teamId": str(u.team_id or ""),
        "joining": u.joining_date, "slipId": r.pk, "month": f"{year}-{month:02d}",
        "status": r.status.title(), "approval": r.approval_status, "emailStatus": r.email_status,
        "number": r.payslip_number, "paymentDate": r.payment_date,
        "typeId": str(r.template_id or ""), "type": r.template.title if r.template else "", "typeSource": source,
        "earnings": earnings, "deductions": deductions, "gross": gross, "totalDeductions": less, "net": net,
        "createdAt": r.created_at, "approvedAt": r.approved_at, "updatedAt": r.updated_at,
        "remarks": [{"id": x.id, "comment": x.comment, "author": name_of(x.author) if x.author else "",
                     "date": x.created_at} for x in r.remark_list.order_by("id")] if r.pk else [],
    }


def state(me, is_hr, year, month):
    org = me.organization_id
    base = {"isHr": is_hr, "company": me.organization.name, "sender": settings.DEFAULT_FROM_EMAIL or "",
            "myId": str(me.pk)}
    slips = PaySlip.objects.filter(user=me, status="GENERATED").order_by("-salary_year", "-salary_month")
    base["mySlips"] = [{"slipId": r.pk, "number": r.payslip_number, "net": float(r.net_salary),
                        "month": f"{r.salary_year}-{r.salary_month:02d}"} for r in slips]
    if not is_hr:
        return base
    people = User.objects.filter(organization_id=org, is_delete=False, is_active=True).select_related("auth_user")
    teams = []
    for t in Team.objects.filter(organization_id=org, is_delete=False).order_by("name"):
        a = Assignment.objects.filter(team=t).first()
        teams.append({"id": str(t.id), "name": t.name, "typeId": str(a.template_id) if a else ""})
    own = dict(Assignment.objects.filter(organization_id=org, employee__isnull=False)
               .values_list("employee_id", "template_id"))
    return {
        **base, "teams": teams,
        "employees": [{**person_row(u, year, month), "ownTypeId": str(own.get(u.pk, ""))} for u in people],
        "templates": [{"id": str(t.id), "title": t.title, "description": t.description, "example": t.example,
                       "earnings": t.earnings, "deductions": t.deductions}
                      for t in PayslipTemplate.objects.filter(organization_id=org, is_active=True).order_by("id")],
    }


def pdf_bytes(r):
    earnings, deductions, gross, less, net = totals(r)
    u, buf = r.user, BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    c.setFillColorRGB(0.15, 0.39, 0.92)
    c.rect(0, height - 90, width, 90, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(40, height - 45, u.organization.name)
    c.setFont("Helvetica", 10)
    c.drawString(40, height - 68, f"PAYSLIP {r.salary_month:02d}/{r.salary_year}   {r.payslip_number}")
    c.setFillColorRGB(0.1, 0.15, 0.25)
    y = height - 120

    def line(label, right="", bold=False, gap=17):
        nonlocal y
        if y < 50:
            c.showPage()
            y = height - 50
        c.setFont("Helvetica-Bold" if bold else "Helvetica", 10)
        c.drawString(40, y, label)
        c.drawRightString(width - 40, y, right)
        y -= gap

    line(f"Name: {name_of(u)}", f"Employee ID: {u.user_code}")
    line(f"Department: {u.department or '-'}", f"Designation: {u.designation or '-'}", gap=30)
    for title, rows, total in (("Earnings", earnings, gross), ("Deductions", deductions, less)):
        line(title, "Amount (Rs.)", bold=True)
        for x in rows:
            line(x["name"], f"{x['value']:,.2f}")
        line(f"Total {title.lower()}", f"{total:,.2f}", bold=True, gap=30)
    line("NET PAY", f"Rs. {net:,.2f}", bold=True)
    c.save()
    return buf.getvalue()


def slip_pdf(r):
    if r.payslip_file and r.payslip_file.storage.exists(r.payslip_file.name):
        with r.payslip_file.open("rb") as f:
            return f.read()
    return pdf_bytes(r)  # file lost (e.g. redeploy): rebuild from the saved amounts


def send(me, slips, subject, message):
    if not (settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD):
        raise ValidationError("Set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in .env.")
    result = {"sent": 0, "failed": 0}
    for r in slips:
        words = {"employee_name": name_of(r.user), "pay_period": f"{r.salary_month:02d}/{r.salary_year}",
                 "net_pay": f"Rs. {r.net_salary:,.2f}", "company_name": me.organization.name}
        s, body = subject, message
        for k, v in words.items():
            s, body = s.replace("{{%s}}" % k, v), body.replace("{{%s}}" % k, v)
        try:
            if not r.user.auth_user.email:
                raise ValueError("No email address")
            mail = EmailMessage(s.replace("\n", " "), body, settings.DEFAULT_FROM_EMAIL,
                                [r.user.auth_user.email], connection=get_connection(timeout=30))
            mail.attach(f"{r.payslip_number}.pdf", slip_pdf(r), "application/pdf")
            mail.send()
            r.email_status, result["sent"] = "Sent", result["sent"] + 1
        except Exception as e:  # one bad address must not stop the others
            print(f"Payslip mail failed for {r.pk}: {e}")
            r.email_status, result["failed"] = "Failed", result["failed"] + 1
        r.save()
    return result


def act(me, d, year, month):
    org, action = me.organization_id, d.get("action")
    people = User.objects.filter(organization_id=org, is_delete=False, is_active=True)
    teams = Team.objects.filter(organization_id=org, is_delete=False)
    templates = PayslipTemplate.objects.filter(organization_id=org, is_active=True)

    if action == "save_template":
        t = templates.get(pk=d["id"])
        t.earnings, t.deductions = clean_items(d["earnings"]), clean_items(d["deductions"])
        with_values(t.earnings + t.deductions, t.earnings)  # rejects circular rules
        t.save()
    elif action == "save_team":
        t = teams.get(pk=d["id"]) if d.get("id") else Team(organization_id=org)
        t.name = d.get("name", "")
        t.save()
        if d.get("typeId"):
            Assignment.objects.update_or_create(team=t, defaults={
                "organization_id": org, "template": templates.get(pk=d["typeId"])})
        else:
            Assignment.objects.filter(team=t).delete()
    elif action == "delete_team":
        t = teams.get(pk=d["id"])
        if people.filter(team=t).exists():
            raise ValidationError("Move the employees to another team first.")
        Assignment.objects.filter(team=t).delete()
        t.is_delete = True
        t.save()
    elif action == "save_employee":
        u = people.get(pk=d["userId"])
        team = teams.get(pk=d["teamId"]) if d.get("teamId") else None
        people.filter(pk=u.pk).update(team=team, department=d.get("department", "")[:150])
        if d.get("typeId"):
            Assignment.objects.update_or_create(employee=u, defaults={
                "organization_id": org, "template": templates.get(pk=d["typeId"])})
        else:
            Assignment.objects.filter(employee=u).delete()
    elif action in ("save_slip", "approve", "reopen", "add_remark"):
        for u in people.filter(pk__in=d["userIds"]):
            r, _ = record(u, year, month)
            if action == "add_remark":
                text = d.get("comment", "").strip()[:1000]
                if not text:
                    raise ValidationError("Enter a remark.")
                r.save()
                Remark.objects.create(payslip=r, author=me, comment=text)
                continue
            if action == "reopen":
                if r.payslip_file:
                    r.payslip_file.delete(save=False)
                r.status, r.approval_status, r.email_status = "PENDING", "Pending approval", "Not Sent"
                r.payslip_number, r.approved_by, r.approved_at = "", None, None
            elif r.status != "PENDING":
                raise ValidationError(f"{name_of(u)}: payslip is already generated. Reopen it to edit.")
            elif action == "save_slip":
                r.earnings, r.deductions = clean_items(d["earnings"]), clean_items(d["deductions"])
                r.approval_status, r.approved_by, r.approved_at = "Pending approval", None, None
            else:
                if not r.template or totals(r)[4] <= 0:
                    raise ValidationError(f"{name_of(u)}: assign a payslip type and enter the salary first.")
                r.approval_status, r.approved_by, r.approved_at = "Approved", me, timezone.now()
            r.save()
    elif action == "delete_remark":
        Remark.objects.filter(pk=d["id"], payslip__organization_id=org).delete()
    elif action == "generate":
        for u in people.filter(pk__in=d["userIds"]):
            r, _ = record(u, year, month)
            if r.status != "PENDING" or r.approval_status != "Approved":
                raise ValidationError(f"{name_of(u)}: approve the payslip before generating.")
            earnings, deductions, gross, less, net = totals(r)
            if net <= 0:
                raise ValidationError(f"{name_of(u)}: net pay must be above 0.")
            r.gross_salary, r.total_deductions, r.net_salary = str(gross), str(less), str(net)
            r.basic_salary = str(next((x["value"] for x in earnings if x["id"] == "basic"), 0))
            r.earnings, r.deductions = earnings, deductions
            r.payslip_type = PayslipType.objects.get_or_create(
                organization_id=org, name=r.template.title, is_active=True)[0]
            r.status, r.email_status = "GENERATED", "Not Sent"
            r.payslip_number = f"PS-{year}{month:02d}-{u.user_code}"
            r.payslip_file.save(f"{r.payslip_number}.pdf", ContentFile(pdf_bytes(r)), save=False)
            r.save()
    else:
        raise ValidationError("Unknown action.")


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@org_access(safe, True)
def payslip(request, me, _manager):
    is_hr = getattr(me, "is_super", False) or bool(me.role and me.role.name in HR_ROLES)

    rights = {k: can(me, f"payslips.{k}") for k in set(NEEDS.values())}
    see_all = can(me, "payslips.view") or any(rights.values())

    if request.method == "GET" and request.GET.get("pdf"):
        slips = PaySlip.objects.filter(organization_id=me.organization_id, status="GENERATED")
        r = (slips if see_all else slips.filter(user=me)).get(pk=request.GET["pdf"])
        response = HttpResponse(slip_pdf(r), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{r.payslip_number}.pdf"'
        return response

    raw = (request.data if request.method == "POST" else request.GET).get("month")
    today = timezone.localdate()
    year, month = map(int, raw.split("-")) if raw else (today.year, today.month)
    if not 1 <= month <= 12:
        raise ValidationError("Invalid month.")

    if see_all and not PayslipTemplate.objects.filter(organization_id=me.organization_id).exists():
        for title, earnings, deductions in DEFAULTS:
            PayslipTemplate.objects.create(organization_id=me.organization_id, title=title,
                                           earnings=earnings, deductions=deductions)

    result = None
    if request.method == "POST":
        d = request.data
        if not rights.get(NEEDS.get(d.get("action"))):
            raise PermissionError
        if not is_hr:  # nobody except HR may change their own payslip
            ids = [str(i) for i in d.get("userIds") or []] + [str(d.get("userId"))]
            own_remark = d.get("action") == "delete_remark" and Remark.objects.filter(
                pk=d.get("id"), payslip__user=me).exists()
            if str(me.pk) in ids or own_remark:
                raise PermissionError
        if d.get("action") == "email":  # outside the transaction: a sent mail cannot be rolled back
            slips = PaySlip.objects.filter(organization_id=me.organization_id, status="GENERATED",
                                           salary_year=year, salary_month=month, user_id__in=d["userIds"])
            if not slips:
                raise ValidationError("Generate the payslips first.")
            result = send(me, slips, d["subject"], d["message"])
        else:
            with transaction.atomic():
                act(me, d, year, month)
    data = state(me, see_all, year, month)
    data["can"] = rights
    data["orgs"], data["orgId"] = getattr(me, "org_choices", []), me.organization_id
    return Response({"state": data, "result": result})