import re
from functools import wraps
from django.core.exceptions import ValidationError, ObjectDoesNotExist
from django.contrib.auth.models import User as AuthUser
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import transaction, IntegrityError
from django.db.models import Q
from django.utils import timezone
from django.utils.dateformat import format as dfmt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .GoalsReview import pick_org
from .user import COUNTRY_CODES, PHONE_LENGTHS, handled_teams
from .models import (OnboardingEmployee as Emp, OnboardingTask as Task, OnboardingDocumentType as DocType,
    OnboardingDocument as Doc, OrientationSession as Session, OnboardingSetupItem as Setup,
    OnboardingMessage as Msg, OnboardingActivity as Activity, SchedulePlan as Plan, Team, User)

HR_ROLES = {"ADMIN", "SUPER_ADMIN", "HR_MANAGER"}
DEFAULT_TASKS = ["Offer accepted", "Employee details collected", "Documents verified", "Welcome email sent", "IT setup request created"]
DEFAULT_DOCS = ["Offer Letter", "Appointment Letter", "Personal ID", "Degree Certificate"]
FIELDS = {"name": "name", "email": "email", "phone": "phone", "position": "position", "department": "department",
          "manager": "manager", "location": "location", "employment": "employment_type", "joining": "joining_date", "hr": "hr_owner"}


def permissions_of(me):
    """Keys given to this person, e.g. {"job_portal.create"}.
    TODO: read them from access.py. Until then: no access for non-HR users."""
    return set()


def access_view(module=None):
    """HR roles get everything (me.perms = None). Others need a key in `module`.
    Also: tenant (organization), transaction, errors -> 400."""
    def wrap(fn):
        @wraps(fn)
        def inner(request, *args, **kwargs):
            me = getattr(request.user, "lernevo_user", None)
            if me:
                pick_org(me, request)
            if not me or not me.organization_id:
                return Response({"detail": "Access denied."}, status=403)
            is_hr = me.is_super or bool(me.role and me.role.name in HR_ROLES)
            me.perms = None if is_hr else set(permissions_of(me))
            if not is_hr and not (module and any(p.startswith(module + ".") for p in me.perms)):
                return Response({"detail": "Access denied."}, status=403)
            try:
                with transaction.atomic():
                    return fn(request, me, *args, **kwargs)
            except ValidationError as e:
                return Response({"detail": " ".join(e.messages)}, status=400)
            except ObjectDoesNotExist:
                return Response({"detail": "Record not found."}, status=404)
            except IntegrityError:
                return Response({"detail": "Duplicate record."}, status=400)
            except (KeyError, ValueError, TypeError) as e:
                return Response({"detail": f"Invalid data: {e}"}, status=400)
        return inner
    return wrap


hr_view = access_view()  # HR only


def can(me, key):
    return me.perms is None or key in me.perms


def need(me, key):
    if not can(me, key):
        raise PermissionDenied("You do not have access to do this.")


def put_plan(o, me):
    """Orientation session -> Scheduler 'training' plan. Needs the joiner's login account."""
    e = o.employee
    user = e.user or User.objects.filter(organization_id=me.organization_id, auth_user__email__iexact=e.email, is_delete=False).first()
    if not user:
        return  # no account yet: retried on the next request
    plan = o.schedule_plan or Plan(organization_id=me.organization_id, created_by=me)
    plan.user, plan.plan_type, plan.title = user, "training", o.name[:80]
    plan.date, plan.start_time, plan.end_time = o.date, o.start_time, o.end_time
    plan.note = " · ".join(x for x in (o.mode, f"Owner: {o.owner}", o.note) if x)[:300]
    plan.is_delete = o.status == "Cancelled"
    plan.save()
    if not o.schedule_plan:
        o.schedule_plan = plan
        o.save()


def drop_plans(sessions):
    Plan.objects.filter(orientation_session__in=sessions).update(is_delete=True)


def sync_plans(me):
    for o in Session.objects.filter(employee__organization_id=me.organization_id, employee__is_delete=False,
                                    schedule_plan__isnull=True).exclude(status="Cancelled").select_related("employee"):
        o.refresh_from_db()  # real date/time objects
        put_plan(o, me)


ACTION_KEYS = {"check_hire": "create", "create": "create", "update": "update", "complete": "update", "delete": "delete",
               "task_add": "tasks.manage", "task_update": "tasks.manage", "task_delete": "tasks.manage",
               "doc_add": "documents.manage", "doc_upload": "documents.manage", "doc_clear": "documents.manage",
               "doc_delete": "documents.manage", "doctype_save": "documents.types", "doctype_delete": "documents.types",
               "setup": "setup.manage", "setup_assign": "setup.manage", "message": "messages.send",
               "session_add": "orientation.manage", "session_update": "orientation.manage",
               "session_delete": "orientation.manage", "note_add": "audit.notes", "note_update": "audit.notes",
               "note_delete": "audit.notes"}


def check_action(me, action, d):
    if action == "doc_update":
        if "name" in d:
            need(me, "onboarding.documents.manage")
        if "status" in d:
            need(me, "onboarding.documents.verify")
    elif action.startswith("session_") and can(me, "onboarding.joining_plan.manage"):
        return
    elif action in ACTION_KEYS:
        need(me, "onboarding." + ACTION_KEYS[action])


def same_text(value):
    return " ".join(str(value or "").split()).casefold()


def contact_errors(d, org, current=None):
    """Duplicate name / email and phone format. On update, only changed values are checked."""
    errors = {}
    hires = Emp.objects.filter(organization_id=org, is_delete=False)
    if current:
        hires = hires.exclude(pk=current.pk)

    name = same_text(d.get("name"))
    if name and (not current or name != same_text(current.name)):
        users = User.objects.filter(organization_id=org, is_delete=False).select_related("auth_user")
        taken = [e.name for e in hires] + [u.auth_user.get_full_name() or u.auth_user.username for u in users]
        if name in map(same_text, taken):
            errors["name"] = "An employee with this name already exists."

    email = str(d.get("email") or "").strip().lower()
    if email and (not current or email != current.email.lower()):
        try:
            validate_email(email)
        except ValidationError:
            errors["email"] = "Enter a valid email address."
        else:
            if (hires.filter(email__iexact=email).exists() or
                    AuthUser.objects.filter(Q(email__iexact=email) | Q(username__iexact=email)).exists()):
                errors["email"] = "An employee with this email already exists."

    phone = str(d.get("phone") or "").strip()
    if phone and (not current or phone != current.phone):
        code, _, number = phone.partition(" ")
        low, high = PHONE_LENGTHS.get(code, (0, 0))
        if code not in COUNTRY_CODES or not re.fullmatch(r"[0-9]+", number) or not low <= len(number) <= high:
            errors["phone"] = "Enter a country code and a valid phone number, e.g. +91 9876543210."
    return errors


def manager_options(org):
    """Managers of this organization with the teams they handle."""
    found = {}

    def add(name, teams):
        entry = found.setdefault(same_text(name), {"name": name, "teams": set()})
        entry["teams"].update(teams)

    users = User.objects.filter(organization_id=org, is_delete=False, is_active=True,
                                role__name__in=["MANAGER", "HR_MANAGER"]
                                ).select_related("auth_user", "organization").prefetch_related("organization__teams")
    for u in users:
        add(u.auth_user.get_full_name() or u.auth_user.username, [t.name for t in handled_teams(u)])
    # managers added from the Scheduler
    for t in Team.objects.filter(organization_id=org, is_delete=False, manager__is_delete=False).select_related("manager"):
        add(t.manager.name, [t.name])
    return [{"name": m["name"], "teams": sorted(m["teams"])}
            for m in sorted(found.values(), key=lambda m: same_text(m["name"]))]


def state(request, me):
    org = me.organization_id
    emps = Emp.objects.filter(organization_id=org, is_delete=False).prefetch_related("tasks", "documents__document_type", "messages")

    def employee(e):
        sent = {}
        for m in e.messages.all():  # newest first
            sent.setdefault(m.message_type, dfmt(timezone.localtime(m.sent_at), "d/m/Y"))
        return {
            **{k: getattr(e, v) for k, v in FIELDS.items()},
            "id": e.id, "status": e.status, "progress": e.progress,
            "stage": "Completed" if e.status == "Joined" else e.stage,
            "welcomeSent": sent.get("welcome"), "lastReminder": sent.get("reminder"), "itAssigned": e.it_assigned_industry,
            "tasks": [{"id": t.id, "title": t.title, "done": t.done, "owner": t.owner, "due": t.due_date or ""} for t in e.tasks.all()],
            "docs": [{"id": d.id, "name": d.name, "status": d.status,
                      "required": d.document_type.required if d.document_type else True,
                      "filename": d.filename, "submitted": d.submitted_at,
                      "dataUrl": request.build_absolute_uri(d.file.url) if d.file else ""} for d in e.documents.all()],
        }

    see_personal = can(me, "onboarding.personal.view") or can(me, "onboarding.update")
    see_docs = can(me, "onboarding.documents.view")

    def visible(e):
        data = employee(e)
        if not see_personal:
            data["email"] = data["phone"] = ""
        if not see_docs:
            data["docs"] = []
        return data

    live = {"employee__organization_id": org, "employee__is_delete": False}
    return {
        "orgs": getattr(me, "org_choices", []), "orgId": org,
        "employees": [visible(e) for e in emps],
        "managers": manager_options(org),
        "documentTypes": list(DocType.objects.filter(organization_id=org).values("id", "name", "required", "archived")),
        "setupStatuses": {f"{s.employee_id}:{s.industry}:{s.title}": "Completed" if s.status == "Done" else s.status
                          for s in Setup.objects.filter(**live)},
        "orientations": [{"id": o.id, "empId": o.employee_id, "name": o.name, "date": f"{o.date} {o.start_time:%H:%M}",
                          "end": f"{o.end_time:%H:%M}", "owner": o.owner, "mode": o.mode, "note": o.note, "status": o.status}
                         for o in Session.objects.filter(**live)],
        "activities": [{"id": a.id, "title": a.title, "time": dfmt(timezone.localtime(a.created_at), "d M, h:i A")}
                       for a in Activity.objects.filter(organization_id=org)[:50]],
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@access_view("onboarding")
def onboarding(request, me):
    """GET: full page data. POST {action,...}: change, then return fresh data."""
    if not DocType.objects.filter(organization_id=me.organization_id).exists():
        for n in DEFAULT_DOCS:
            DocType.objects.create(organization_id=me.organization_id, name=n)
    if request.method == "GET":
        sync_plans(me)
        return Response(state(request, me))
    d, org = request.data, me.organization_id
    action = d["action"]
    check_action(me, action, d)

    def emp(pk=None):
        return Emp.objects.select_for_update().get(pk=pk or d["employee"], organization_id=org, is_delete=False)

    def child(model):
        return model.objects.get(pk=d["id"], employee__organization_id=org, employee__is_delete=False)

    def log(title, employee=None, note=False):
        Activity.objects.create(organization_id=org, employee=employee, title=title[:300], is_note=note, created_by=me)

    if action == "check_hire":
        return Response({"errors": contact_errors(d, org)})

    if action == "create":
        errors = contact_errors(d, org)
        if errors:
            raise ValidationError(list(errors.values()))
        if not all(d.get(k) for k in ("name", "email", "position", "department", "employment", "joining")):
            raise ValidationError("Please complete the required fields.")
        # empty values are saved as empty, so model defaults are not filled in
        data = {v: d[k] or "" for k, v in FIELDS.items() if k in d}
        e = Emp.objects.create(organization_id=org, **data)
        for i, title in enumerate(DEFAULT_TASKS):
            Task.objects.create(employee=e, title=title, order=i, owner=e.manager or e.hr_owner, due_date=e.joining_date)
        for t in DocType.objects.filter(organization_id=org, archived=False):
            Doc.objects.create(employee=e, document_type=t, name=t.name, status="Not Submitted")
        log(f"{e.name} added to onboarding", e)
    elif action == "update":
        e = emp()
        errors = contact_errors(d, org, e)
        if errors:
            raise ValidationError(list(errors.values()))
        for k, v in FIELDS.items():
            if k in d:
                setattr(e, v, d[k])
        e.save()
        log(f"{e.name} profile updated", e)
    elif action == "delete":
        e = emp()
        drop_plans(e.orientations.all())
        e.is_delete = True
        e.save()
        log(f"{e.name} removed from onboarding")
    elif action == "complete":
        e = emp()
        for t in e.tasks.all():
            t.done = True
            t.save()
        e.status, e.stage, e.progress = "Joined", "Ready to Join", 100
        e.save()
        log(f"{e.name} onboarding completed", e)
    elif action in ("task_add", "task_update", "task_delete"):
        t = Task(employee=emp()) if action == "task_add" else child(Task)
        e = emp(t.employee_id)
        if action == "task_delete":
            t.delete()
        else:
            for k, f in {"title": "title", "owner": "owner", "due": "due_date", "done": "done"}.items():
                if k in d:
                    setattr(t, f, d[k] if k != "due" else d[k] or None)
            t.save()
        e.recalculate_progress()
        log(f"Checklist updated for {e.name}", e)
    elif action == "doc_add":
        e = emp()
        Doc.objects.create(employee=e, name=d["name"], status="Not Submitted")
        log(f"Document added for {e.name}", e)
    elif action in ("doc_update", "doc_upload", "doc_clear", "doc_delete"):
        doc = child(Doc)
        if action == "doc_upload":
            f = request.FILES["file"]
            doc.file, doc.filename, doc.status, doc.submitted_at = f, f.name[:255], "Submitted", timezone.now()
        elif action == "doc_clear":
            if doc.file:
                old, store = doc.file.name, doc.file.storage
                transaction.on_commit(lambda: store.delete(old))
            doc.file, doc.filename, doc.file_size, doc.submitted_at, doc.status = None, "", 0, None, "Not Submitted"
        elif action == "doc_update":
            doc.name = d.get("name", doc.name)
            doc.status = d.get("status", doc.status).replace("Under Review", "Under Verification")
            if doc.status == "Verified":
                doc.verified_by = me
        if action == "doc_delete":
            doc.delete()
        else:
            doc.save()
        log(f"{doc.name} updated for {doc.employee.name}", doc.employee)
    elif action == "doctype_save":
        t = DocType.objects.get(pk=d["id"], organization_id=org) if d.get("id") else DocType(organization_id=org)
        new = t.pk is None
        t.name, t.required = d["name"], d["required"]
        t.save()
        if new:
            for e in Emp.objects.filter(organization_id=org, is_delete=False).exclude(status="Joined"):
                Doc.objects.create(employee=e, document_type=t, name=t.name, status="Not Submitted")
        else:
            t.documents.update(name=t.name)
    elif action == "doctype_delete":
        t = DocType.objects.get(pk=d["id"], organization_id=org)
        if t.documents.exists():
            t.archived = True
            t.save()
        else:
            t.delete()
    elif action == "setup":
        e = emp()
        status = "Done" if d["status"] == "Completed" else d["status"]
        if status not in ("Pending", "In Progress", "Done"):
            raise ValidationError("Invalid setup status.")
        Setup.objects.update_or_create(employee=e, industry=d["industry"], title=d["title"], defaults={"status": status})
    elif action == "setup_assign":
        for pk in d["employees"]:
            e = emp(pk)
            e.it_assigned_industry = d["industry"]
            e.save()
            for title in d["titles"]:
                s, _ = Setup.objects.get_or_create(employee=e, industry=d["industry"], title=title)
                if s.status == "Pending":
                    s.status = "In Progress"
                    s.save()
        log(f"{d['industry']} setup assigned")
    elif action == "message":
        for m in d["messages"]:
            e = emp(m["empId"])
            send_mail(m["subject"], m["body"], None, [e.email])
            Msg.objects.create(organization_id=org, employee=e, message_type=m["type"], to_email=e.email,
                               subject=m["subject"][:255], body=m["body"], sent_by=me)
            log(f"{'Welcome email' if m['type'] == 'welcome' else 'Reminder'} sent to {e.name}", e)
    elif action in ("session_add", "session_update", "session_delete"):
        if action == "session_add":
            for s in d["sessions"]:
                date, start = s["date"].split(" ")
                Session.objects.get_or_create(employee=emp(s["empId"]), name=s["name"].strip(), date=date, defaults={
                    "start_time": start, "end_time": s["end"], "owner": s["owner"],
                    "mode": s.get("mode", "In person"), "note": s.get("note", "")[:300]})
            log("Orientation assigned")
        else:
            o = child(Session)
            if action == "session_delete":
                drop_plans([o])
                o.delete()
            else:
                if "date" in d:
                    o.date, o.start_time = d["date"].split(" ")
                    o.start_time = timezone.datetime.strptime(o.start_time, "%H:%M").time()
                    o.end_time = timezone.datetime.strptime(d["end"], "%H:%M").time()
                for k in ("name", "owner", "status"):
                    if k in d:
                        setattr(o, k, d[k])
                o.save()
                o.refresh_from_db()
                if o.schedule_plan:
                    put_plan(o, me)
    elif action == "note_add":
        e = emp()
        log(f"{e.name}: {d['title']}", e, True)
    elif action in ("note_update", "note_delete"):
        a = Activity.objects.get(pk=d["id"], organization_id=org)
        if action == "note_delete":
            a.delete()
        else:
            a.title = d["title"][:300]
            a.save()
    else:
        raise ValidationError("Unknown action.")
    sync_plans(me)
    return Response(state(request, me))