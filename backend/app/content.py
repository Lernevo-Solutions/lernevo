import base64, hashlib, json, re, shutil, zipfile
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.urls import path
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Course, CourseAsset, CoursePackage

EDITOR_ROLES = {"ADMIN", "SUPER_ADMIN", "TRAINER", "HR_MANAGER", "MANAGER"}
EXT = {"video": {".mp4", ".m4v", ".webm", ".ogv", ".mov"}, "audio": {".mp3", ".m4a", ".mp4", ".webm", ".ogg", ".wav"}}
DATA_URL = re.compile(r"^data:(image/(png|jpeg|gif|webp));base64,(.+)$", re.S)
MAX_BYTES = 300 * 1024 * 1024


def current_user(request, editor=False):
    user = getattr(request.user, "lernevo_user", None)
    if not user or not user.organization_id:
        raise PermissionDenied("No organization for this account.")
    if editor and not (user.role and user.role.name in EDITOR_ROLES):
        raise PermissionDenied("You cannot edit or publish content.")
    return user


def get_course(user, pk):
    return get_object_or_404(Course, pk=pk, organization_id=user.organization_id, is_delete=False)


def extract_images(node, folder):
    """data: URL images -> real files (same bytes, no re-compression)."""
    if isinstance(node, dict):
        return {k: extract_images(v, folder) for k, v in node.items()}
    if isinstance(node, list):
        return [extract_images(v, folder) for v in node]
    match = DATA_URL.match(node) if isinstance(node, str) else None
    if not match:
        return node
    raw = base64.b64decode(match.group(3))
    name = f"assets/{hashlib.sha256(raw).hexdigest()[:20]}.{match.group(2)}"
    (folder / name).write_bytes(raw)
    return "asset:" + name


def build_package(course, version):
    rel = f"packages/{course.pk}/v{version}"
    folder = Path(settings.MEDIA_ROOT) / rel
    shutil.rmtree(folder, ignore_errors=True)
    (folder / "assets").mkdir(parents=True)

    data = extract_images({"meta": course.meta, "content": course.content}, folder)
    assets = {}
    slide_ids = {str(s.get("id")) for s in course.content.get("slides", [])}
    for a in course.assets.all():
        if a.slide_id not in slide_ids:
            continue
        name = f"assets/{a.kind}-{a.pk}{Path(a.file.name).suffix.lower()}"
        with a.file.open("rb") as src, open(folder / name, "wb") as dst:
            shutil.copyfileobj(src, dst)  # byte-for-byte copy: quality same
        assets[f"{a.kind}:{a.slide_id}"] = name

    manifest = {"courseId": str(course.pk), "version": version, "title": course.title, "assets": assets, **data}
    (folder / "course.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

    zip_rel = f"{rel}.zip"
    with zipfile.ZipFile(Path(settings.MEDIA_ROOT) / zip_rel, "w") as z:
        for f in folder.rglob("*"):
            if f.is_file():
                method = zipfile.ZIP_DEFLATED if f.suffix == ".json" else zipfile.ZIP_STORED
                z.write(f, f.relative_to(folder).as_posix(), compress_type=method)
    return rel, zip_rel


class CourseSave(APIView):
    """POST /courses/  -> create or update the draft"""
    authentication_classes = [TokenAuthentication]  # api.js: Authorization: Token <key>
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = current_user(request, editor=True)
        d = request.data
        content = d.get("content")
        if not d.get("client_id") or not isinstance(content, dict) or not isinstance(content.get("slides"), list):
            raise ValidationError("client_id and content.slides are required.")
        course, created = Course.objects.update_or_create(
            organization_id=user.organization_id, client_id=str(d["client_id"]),
            defaults={"title": str(d.get("title") or "Untitled content")[:255],
                      "meta": d.get("meta") or {}, "content": content},
        )
        if created:
            course.created_by = user
            course.save(update_fields=["created_by"])
        return Response({"id": str(course.pk)})


class AssetUpload(APIView):
    """POST /courses/<id>/assets/  (multipart: slide_id, kind, file)"""
    authentication_classes = [TokenAuthentication]  # api.js: Authorization: Token <key>
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        course = get_course(current_user(request, editor=True), pk)
        kind, slide_id, file = request.data.get("kind"), request.data.get("slide_id"), request.FILES.get("file")
        if kind not in EXT or not slide_id or not file:
            raise ValidationError("kind, slide_id and file are required.")
        if Path(file.name).suffix.lower() not in EXT[kind] or file.size > MAX_BYTES:
            raise ValidationError("Unsupported file type or file larger than 300 MB.")
        CourseAsset.objects.update_or_create(course=course, slide_id=slide_id, kind=kind, defaults={"file": file})
        return Response({"ok": True})


class Publish(APIView):
    """POST /courses/<id>/publish/  -> JSON + media -> zip"""
    authentication_classes = [TokenAuthentication]  # api.js: Authorization: Token <key>
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        user = current_user(request, editor=True)
        course = get_course(user, pk)
        with transaction.atomic():
            course = Course.objects.select_for_update().get(pk=course.pk)
            slides = course.content.get("slides") or []
            if not slides:
                raise ValidationError("Add at least one slide before publishing.")
            have = set(course.assets.values_list("kind", "slide_id"))
            for n, s in enumerate(slides, 1):
                voice = s.get("voice") or {}
                if s.get("vfile") and ("video", str(s.get("id"))) not in have:
                    raise ValidationError(f"Slide {n}: video is not uploaded.")
                if voice.get("mode") == "audio" and voice.get("has") and ("audio", str(s.get("id"))) not in have:
                    raise ValidationError(f"Slide {n}: audio is not uploaded.")
            last = course.packages.first()
            version = last.version + 1 if last else 1
            folder, zip_rel = build_package(course, version)
            CoursePackage.objects.create(course=course, version=version, folder=folder,
                                         zip_file=zip_rel, published_by=user)
            course.status = "Published"
            course.save(update_fields=["status", "updated_at"])
        return Response({"id": str(course.pk), "version": version})


class Launch(APIView):
    """GET /courses/<id>/launch/  -> latest published manifest"""
    authentication_classes = [TokenAuthentication]  # api.js: Authorization: Token <key>
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        course = get_course(current_user(request), pk)
        pkg = course.packages.first()
        if not pkg:
            raise ValidationError("This course is not published yet.")
        manifest = json.loads((Path(settings.MEDIA_ROOT) / pkg.folder / "course.json").read_text("utf-8"))
        base = request.build_absolute_uri(f"{settings.MEDIA_URL}{pkg.folder}/")
        return Response({"version": pkg.version, "base_url": base, "manifest": manifest})


urlpatterns = [
    path("courses/", CourseSave.as_view()),
    path("courses/<uuid:pk>/assets/", AssetUpload.as_view()),
    path("courses/<uuid:pk>/publish/", Publish.as_view()),
    path("courses/<uuid:pk>/launch/", Launch.as_view()),
]