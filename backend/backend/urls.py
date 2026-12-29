from pathlib import Path

from django.conf import settings
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.decorators.clickjacking import xframe_options_exempt
from django.views.static import serve

from app import views as app_views


@xframe_options_exempt
def media_file(request, path):
    response = serve(request, path, document_root=settings.MEDIA_ROOT)
    if "download" in request.GET:
        response["Content-Disposition"] = f'attachment; filename="{Path(path).name}"'
    return response


urlpatterns = [
    path('admin/', admin.site.urls),
    path('test-vertex-rest/', app_views.test_vertex_rest),
    path('ai/health/', app_views.ai_health_check),
    path('api/', include('app.urls')),
]

if settings.ENV != "PROD":
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", media_file)]