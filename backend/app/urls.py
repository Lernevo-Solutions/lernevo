# app/urls.py - UPDATE THIS
from django.urls import path, include
from app import Scheduler
from rest_framework.routers import DefaultRouter

# Add this import for views
from . import views  # ⬅️ ADD THIS LINE

from .views import (
    AssignTrainerAPIView,
    DBCheckView,
    DetectResumeAPIView,
    ForcePasswordUpdateView,
    ResumeViewSet,
    EnquiryCreateAPIView,
    OTPView,
    PasswordResetRequestView,
    RegisterView,
    LoginView,
    CheckAvailabilityView,
    ProfileView,
    ChangePasswordView,
    ProfileImageUploadView,
    PasswordResetConfirmView,
    ContactMessageCreateAPIView,
    AnalyzeSkillGapAPIView,
    DemoBookingCreateAPIView,
    FeedbackAPIView,
)
from .roles_views import (
    RolesAcceptAPIView,
    RolesCancelAPIView,
    RolesChangeRoleAPIView,
    RolesInvitationLookupAPIView,
    RolesInviteAPIView,
    RolesMembersAPIView,
    RolesResendAPIView,
    RolesStatsAPIView,
)
from .trainer_views import (
    TrainerRolesStatsAPIView,
    TrainerRolesMembersAPIView,
    TrainerRolesInviteAPIView,
    TrainerRolesChangeRoleAPIView,
)
from .views import UserAssignmentOptionsView, UserAssignmentViewSet
from . import Scheduler as scheduler
from . import timesheet
from . import Onboarding, Offboarding
from . import Jobportal, GoalsReview
from . import Document, Performance, Payslip, LeavePermission
from .content import urlpatterns as content_urls
from . import organization
from . import user as user_api
from . import jobcode as jobcode_api
from . import permission
from . import studio
from .roles import (RoleDetailAPIView, RoleListCreateAPIView,
                    SupportAssignmentCreateAPIView, SupportAssignmentDetailAPIView)
# ✅ ROUTER
router = DefaultRouter()
router.register(r'resumes', ResumeViewSet, basename='resume')
router.register(r'assignments', UserAssignmentViewSet, basename='assignment')

urlpatterns = [

    # 🔥 NORMAL APIs
    path('register/', RegisterView.as_view()),
    path('login/', LoginView.as_view()),
    path('otp/', OTPView.as_view()),
    path('check-availability/', CheckAvailabilityView.as_view()),
    path('db-check/', DBCheckView.as_view()),

    path("profile/", ProfileView.as_view()),
    path("profile/change-password/", ChangePasswordView.as_view()),
    path("profile/upload-image/", ProfileImageUploadView.as_view()),

    path("password-reset/", PasswordResetRequestView.as_view()),
    path("password-reset-confirm/", PasswordResetConfirmView.as_view()),

    path("contact/", ContactMessageCreateAPIView.as_view()),
    path("enquiry/", EnquiryCreateAPIView.as_view()),
    path("book-demo/", DemoBookingCreateAPIView.as_view()),
    
    # 🔥 VERTEX AI ENDPOINTS - Now views is defined
    path("ai/summary/", views.ai_generate_summary, name='ai-summary'),
    path("ai/projects/", views.ai_generate_projects, name='ai-projects'),
    path("ai/experience/", views.ai_generate_experience, name='ai-experience'),
    path("ai/certifications/", views.ai_generate_certifications, name='ai-certifications'),
    path("ai/education/", views.ai_generate_education, name='ai-education'),
    path("ai/skills/", views.ai_suggest_skills, name='ai-skills'),
    path("ai/health/", views.ai_health_check, name='ai-health'),
    path("test-vertex-rest/", views.test_vertex_rest),
    path(
        "analyze-skill-gap/",
        AnalyzeSkillGapAPIView.as_view(),
        name="analyze-skill-gap"
    ),
  path('detect-resume/', DetectResumeAPIView.as_view(), name='detect-resume'),
  path('users/', views.user_management_api, name='user_management'),
  path('roles/members/', RolesMembersAPIView.as_view(), name='roles-members'),
  path('roles/stats/', RolesStatsAPIView.as_view(), name='roles-stats'),
  path('roles/invite/', RolesInviteAPIView.as_view(), name='roles-invite'),
  path('roles/resend/', RolesResendAPIView.as_view(), name='roles-resend'),
  path('roles/cancel/', RolesCancelAPIView.as_view(), name='roles-cancel'),
  path('roles/change-role/', RolesChangeRoleAPIView.as_view(), name='roles-change-role'),
  path('roles/invitation/<str:token>/', RolesInvitationLookupAPIView.as_view(), name='roles-invitation'),
  path('roles/accept/', RolesAcceptAPIView.as_view(), name='roles-accept'),
  path('auth/force-update-password/', ForcePasswordUpdateView.as_view(), name='force_password_update'),
  path('feedback/', views.FeedbackAPIView.as_view(), name='feedback'),
  path('feedback/list/', views.FeedbackListAPIView.as_view(), name='feedback-list'),
  path('trainer/roles/stats/', TrainerRolesStatsAPIView.as_view(), name='trainer-roles-stats'),
    path('trainer/roles/members/', TrainerRolesMembersAPIView.as_view(), name='trainer-roles-members'),
    path('trainer/roles/invite/', TrainerRolesInviteAPIView.as_view(), name='trainer-roles-invite'),
    path('trainer/roles/change-role/', TrainerRolesChangeRoleAPIView.as_view(), name='trainer-roles-change-role'),
  path('roles/assign-trainer/', AssignTrainerAPIView.as_view(), name='roles-assign-trainer'),
  path('assignment-options/', UserAssignmentOptionsView.as_view(), name='assignment-options'),
    *content_urls,
  path("timesheet/setup/", timesheet.setup),
    path("timesheet/entries/", timesheet.entries),
    path("timesheet/entries/save/", timesheet.save_entry),
    path("timesheet/entries/plan/", timesheet.plan_work),
    path("timesheet/entries/approve/", timesheet.approve),
    path("timesheet/entries/reset/", timesheet.reset),

    path("onboarding/", Onboarding.onboarding),
    path("offboarding/", Offboarding.cases),
    path("offboarding/<int:pk>/", Offboarding.case_detail),

    path("jobportal/", Jobportal.jobportal),
    path("goals/", GoalsReview.goals),

    path("documents/", Document.documents),
    path("performance/", Performance.performance),
    path("payslip/", Payslip.payslip),
    path("leave-permission/", LeavePermission.leave_permission),
   
    path("organizations/", organization.organizations),
    path("organizations/<int:pk>/", organization.organization_detail),
    path("organizations/<int:pk>/employees/", organization.organization_employees),
    path("scheduler/plans/", scheduler.plans),
    path("scheduler/plans/<int:pk>/", scheduler.plan_detail),
    path("scheduler/plans/<int:pk>/ack/", scheduler.plan_ack),
    path("scheduler/teams/", scheduler.teams),
    path("scheduler/teams/<int:pk>/", scheduler.team_detail),
    path("scheduler/managers/", scheduler.managers),
    path("scheduler/managers/<int:pk>/", scheduler.manager_detail),
    # User Creation + User Assignments (app/user.py)
    path("user-accounts/options/", user_api.OptionsAPIView.as_view()),
    path("user-accounts/", user_api.UserListCreateAPIView.as_view()),
    path("user-accounts/<uuid:pk>/", user_api.UserDetailAPIView.as_view()),
    path("user-assignments/", user_api.AssignmentListCreateAPIView.as_view()),
    path("user-assignments/job-codes/", user_api.AssignmentJobCodesAPIView.as_view()),
    path("user-assignments/import/", user_api.AssignmentImportAPIView.as_view()),
    path("user-assignments/<int:pk>/", user_api.AssignmentDetailAPIView.as_view()),

    # Job Codes (app/jobcode.py)
    path("job-codes/", jobcode_api.JobCodeListCreateAPIView.as_view()),
    path("job-codes/<int:pk>/", jobcode_api.JobCodeDetailAPIView.as_view()),
    path("permissions/catalog/", permission.sync_catalog),
    path("permissions/people/", permission.permission_people),
    path("permissions/grant/", permission.grant_permissions),
    path("permissions/me/", permission.my_permissions),
    path("permissions/roles/", permission.role_permissions),
    path("permissions/history/", permission.access_history),

    path("questions/", studio.Questions.as_view()),
    path("questions/<int:pk>/", studio.QuestionItem.as_view()),
    path("templates/", studio.Templates.as_view()),
    path("templates/<int:pk>/", studio.TemplateItem.as_view()),
    path("courses/<str:pk>/attempts/", studio.Attempts.as_view()),
    path("courses/<str:pk>/certificate/", studio.CertificateDesign.as_view()),
    path("certificates/", studio.MyCertificates.as_view()),
    path("roles/", RoleListCreateAPIView.as_view()),
    path("roles/<int:pk>/", RoleDetailAPIView.as_view()),
    path("roles/assignments/", SupportAssignmentCreateAPIView.as_view()),
    path("roles/assignments/<int:pk>/", SupportAssignmentDetailAPIView.as_view()),

    # 🔥 IMPORTANT (ADD THIS LINE)
    path('', include(router.urls)),
]
