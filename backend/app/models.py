import uuid
from django.db.models.signals import m2m_changed
from django.dispatch import receiver
from django.db import models, IntegrityError, transaction
from django.contrib.auth.models import User as AuthUser
from django.conf import settings  # ✅ ADD THIS IMPORT
import random

from django.core.exceptions import ValidationError

from datetime import timedelta
from decimal import Decimal
from django.utils import timezone
from django.db import models
from django.core.validators import FileExtensionValidator
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.db.models import Q
import uuid
COUNTRY_CHOICES = [
    ("IN", "India"), ("US", "USA"), ("GB", "UK"), ("AE", "UAE"), ("SG", "Singapore"),
    ("AU", "Australia"), ("CA", "Canada"), ("DE", "Germany"), ("FR", "France"),
    ("JP", "Japan"), ("ZA", "South Africa"), ("NZ", "New Zealand"),
]


class Role(models.Model):
    ROLE_CHOICES = [
        ('USER', 'User'),
        ('TRAINER', 'Trainer'),
        ('ADMIN', 'Admin'),
        ('SUPER_ADMIN', 'Super Admin'),
        ('EMPLOYEE', 'Employee'),
        ('HR_MANAGER', 'HR Manager'),
        ('MANAGER', 'Manager'),
    ]

    name = models.CharField(max_length=50, choices=ROLE_CHOICES, unique=True)
    description = models.TextField(blank=True)

    is_active = models.BooleanField(default=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


# =========================
# ORGANIZATION
# =========================

class Organization(models.Model):
    name = models.CharField(max_length=255)

    email = models.EmailField(
        unique=True,
        null=True,
        blank=True
    )

    mobile = models.CharField(
        max_length=15,
        blank=True,
        default=""
    )

    department = models.CharField(max_length=150, blank=True)
    industry = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, blank=True)
    website = models.URLField(blank=True)

    is_active = models.BooleanField(default=True)
    is_delete = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["name"], condition=models.Q(is_delete=False),
                name="uniq_live_org_name",
            )
        ]

    def clean(self):
        self.name = (self.name or "").strip()
        if not self.name:
            raise ValidationError({"name": "Organization name is required."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class JobCode(models.Model):
    code = models.CharField(
        max_length=50,
        null=True,
        blank=True
    )
    title = models.CharField(max_length=255)

    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="job_codes",
        null=True,
        blank=True,
    )

    department = models.CharField(max_length=150, blank=True)
    description = models.TextField(blank=True)

    category = models.CharField(
        max_length=10,
        choices=[
            ("Primary", "Core Role"),
            ("Mandatory", "Mandatory Role"),
            ("Optional", "Optional Role"),
        ],
        default="Primary",
    )

    status = models.CharField(
        max_length=20,
        choices=[("ACTIVE", "Active"), ("INACTIVE", "Inactive"), ("ON_TRACK", "On Track")],
        default="ACTIVE",
    )
    is_active = models.BooleanField(default=True)
    is_delete = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "code"],
                condition=models.Q(is_delete=False, code__isnull=False),
                name="uniq_live_jobcode_org_code"
            )
        ]

    def save(self, *args, **kwargs):
        self.code = (self.code or "").strip() or None
        self.title = self.title.strip()
        self.department = (self.department or "").strip()
        if not self.is_active:
            self.status = "INACTIVE"
        elif self.status == "INACTIVE":
            self.status = "ACTIVE"
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

# =========================
# WELLNESS TYPE
# =========================
class WellnessType(models.Model):
    WELLNESS_CHOICES = [
        ('FITNESS', 'Fitness'),
        ('NUTRITION', 'Nutrition'),
        ('MENTAL', 'Mental Health'),
        ('LEARNING', 'Learning'),
    ]

    name = models.CharField(max_length=50, choices=WELLNESS_CHOICES, unique=True)
    is_delete = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.get_name_display()


# =========================
# MAIN USER (BUSINESS USER)
# =========================
class User(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    auth_user = models.OneToOneField(
        AuthUser,
        on_delete=models.CASCADE,
        related_name="lernevo_user"
    )

    country_code = models.CharField(max_length=5, default="+91", null=True, blank=True)
    mobile = models.CharField(
        max_length=15,
        null=True,
        blank=True
    )
    user_code = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True,
    )
    role = models.ForeignKey(
        Role,
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )
    is_frozen = models.BooleanField(default=False)
    frozen_at = models.DateTimeField(null=True, blank=True)
    unfrozen_at = models.DateTimeField(null=True, blank=True)
    needs_password_reset = models.BooleanField(default=False)
    is_delete = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    rota_offset = models.PositiveSmallIntegerField(default=0)
    is_first_login = models.BooleanField(default=True)

    last_login = models.DateTimeField(null=True, blank=True)
    expired_at = models.DateTimeField(null=True, blank=True)
    organization = models.ForeignKey(
        "Organization", on_delete=models.PROTECT, null=True, blank=True, related_name="users"
    )
    department = models.CharField(max_length=150, blank=True)
    designation = models.CharField(max_length=150, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    custom_fields = models.JSONField(default=dict, blank=True)
    team = models.ForeignKey("Team", on_delete=models.SET_NULL, null=True, blank=True, related_name="members")
    shift = models.ForeignKey("Shift", on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    country = models.CharField(max_length=2, choices=COUNTRY_CHOICES, default="IN")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

   
    def clean(self):
        errors = {}

        if self.team_id:
            if not self.organization_id or self.team.organization_id != self.organization_id:
                errors["team"] = "Team belongs to a different organization."

        if self.shift_id:
            if not self.organization_id or self.shift.organization_id != self.organization_id:
                errors["shift"] = "Shift belongs to a different organization."

        if self.rota_offset not in (0, 1, 2):
            errors["rota_offset"] = "Rotation offset must be 0, 1, or 2."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean(exclude=["user_code"] if not self.user_code else None)

        if self.user_code:
            super().save(*args, **kwargs)
            return

        for _ in range(10):
            self.user_code = self.generate_unique_code()
            try:
                with transaction.atomic():
                    super().save(*args, **kwargs)
                return
            except IntegrityError:
                if User.objects.filter(user_code=self.user_code).exists():
                    self.user_code = None
                    continue
                raise

        raise ValidationError("Unable to generate a unique user code. Please try again.")

    def generate_unique_code(self):
        while True:
            code = str(random.randint(100000, 999999))
            if not User.objects.filter(user_code=code).exists():
                return code

    def __str__(self):
        username = self.auth_user.username if self.auth_user_id else str(self.pk)
        return f"{username} - {self.user_code or 'No code'}"


class UserAssignment(models.Model):
    STATUS_CHOICES = [
        ("ACTIVE", "Active"),
        ("PENDING", "Pending"),
        ("INACTIVE", "Inactive"),
    ]

    user = models.ForeignKey(
        User,
        on_delete=models.PROTECT,
        related_name="assignments"
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="assignments"
    )
    job_code = models.ForeignKey(
        JobCode,
        on_delete=models.PROTECT,
        related_name="assignments",
        null=True,
        blank=True
    )

    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="ACTIVE"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "job_code"],
                condition=models.Q(status="ACTIVE", is_delete=False),
                name="uniq_active_user_job",
            )
        ]

    def clean(self):
        errors = {}

        if self.user_id and self.user.organization_id != self.organization_id:
            errors["user"] = "User does not belong to this organization."

        if self.job_code_id and self.job_code.organization_id != self.organization_id:
            errors["job_code"] = "Job code belongs to a different organization."

        if self.end_date and self.start_date and self.end_date < self.start_date:
            errors["end_date"] = "End date cannot be before start date."

        if self.status == "ACTIVE" and self.job_code_id:
            duplicate = UserAssignment.objects.filter(
                user_id=self.user_id,
                job_code_id=self.job_code_id,
                status="ACTIVE",
                is_delete=False
            )

            if self.pk:
                duplicate = duplicate.exclude(pk=self.pk)

            if duplicate.exists():
                errors["job_code"] = "This user already has an active assignment for this job code."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.status = (self.status or "ACTIVE").upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user} - {self.job_code}"


class Invitation(models.Model):
    STATUS_CHOICES = [
        ("PENDING", "Pending"),
        ("ACCEPTED", "Accepted"),
        ("CANCELLED", "Cancelled"),
        ("EXPIRED", "Expired"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField()
    role = models.ForeignKey(Role, on_delete=models.PROTECT)
    invited_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_invitations",
    )
    token = models.CharField(max_length=128, unique=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="PENDING")
    expires_at = models.DateTimeField()
    accepted_by = models.OneToOneField(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="accepted_invitation",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    accepted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.email} - {self.role.name} - {self.status}"
 

# =========================
# USER PROFILE (WELLNESS)
# =========================
class UserProfile(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="profile"
    )
    
    profile_image = models.ImageField(
        upload_to="profile_images/",
        null=True,
        blank=True
    )

    height_cm = models.FloatField(null=True, blank=True)
    weight_kg = models.FloatField(null=True, blank=True)

    goal = models.CharField(max_length=255)
    activity_level = models.CharField(max_length=20, choices=[('LOW', 'Low'), ('MEDIUM', 'Medium'), ('HIGH', 'High')], default='MEDIUM')

    assigned_trainer = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_users"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user}"


# =========================
# DAILY PROGRESS
# =========================
class DailyProgress(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    date = models.DateField(auto_now_add=True)

    workout_done = models.BooleanField(default=False)
    calories_consumed = models.IntegerField(null=True, blank=True)
    notes = models.TextField(blank=True)

    def __str__(self):
        return f"{self.user} - {self.date}"


# =========================
# SECURE MESSAGING
# =========================
class Message(models.Model):
    sender = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="sent_messages"
    )
    receiver = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="received_messages"
    )

    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.sender} → {self.receiver}"


class WorkoutGroup(models.Model):
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    
    created_by = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        related_name="created_groups"
    )
    
    members = models.ManyToManyField(
        User, 
        related_name="workout_groups",
        blank=True
    )

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class UserOTP(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    email = models.EmailField(null=True, blank=True)

    user = models.ForeignKey(
        AuthUser,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="otps"
    )

    otp_code = models.CharField(max_length=6)
    is_used = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    is_delete = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"OTP - {self.email or self.user.username}"


class ContactMessage(models.Model):
    INQUIRY_CHOICES = [
        ('general', 'General Inquiry'),
        ('support', 'Customer Support'),
        ('partnership', 'Partnership'),
        ('demo', 'Book a Demo'),
    ]

    name = models.CharField(max_length=150)
    email = models.EmailField()
    subject = models.CharField(max_length=255)
    message = models.TextField()
    inquiry_type = models.CharField(
        max_length=20,
        choices=INQUIRY_CHOICES,
        default='general'
    )

    is_resolved = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} - {self.subject}"


class Enquiry(models.Model):
    INTEREST_CHOICES = [
        ('holistic', 'Holistic Wellness Journey'),
        ('fitness', 'Fitness & Training'),
        ('nutrition', 'Nutrition Guidance'),
        ('mental', 'Mental Wellness'),
        ('sleep', 'Sleep Optimization'),
        ('trainer', 'Become a Trainer'),
    ]

    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    email = models.EmailField()

    interest_area = models.CharField(
        max_length=20,
        choices=INTEREST_CHOICES,
        default='holistic'
    )

    message = models.TextField(blank=True)

    is_trainer = models.BooleanField(default=False)
    agree_to_terms = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.first_name} - {self.interest_area}"


class DemoBooking(models.Model):
    full_name = models.CharField(max_length=150)
    email = models.EmailField()
    preferred_date = models.DateField()
    preferred_time = models.CharField(max_length=20)
    questions = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} - {self.preferred_date}"


##############################################################
# RESUME BUILDER MODELS
##############################################################

class Resume(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey("app.User", on_delete=models.CASCADE, related_name="resumes")

    title = models.CharField(max_length=150, default="My Resume")

    font = models.CharField(max_length=50, default="Inter")
    theme_color = models.CharField(max_length=20, default="#2563eb")
    layout = models.CharField(max_length=50, default="one-col")
    photo_position = models.CharField(max_length=20, default="left")
    photo_size = models.CharField(max_length=20, default="medium")

    canvas_states = models.JSONField(default=dict, blank=True)

    is_delete = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class ResumePersonalInfo(models.Model):
    resume = models.OneToOneField(Resume, on_delete=models.CASCADE, related_name="personal_info")

    full_name = models.CharField(max_length=150, blank=True)
    job_title = models.CharField(max_length=150, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    location = models.CharField(max_length=100, blank=True)
    linkedin = models.CharField(max_length=255, blank=True)
    github = models.CharField(max_length=255, blank=True)

    photo = models.TextField(null=True, blank=True)


class ResumeSummary(models.Model):
    resume = models.OneToOneField(Resume, on_delete=models.CASCADE, related_name="summary")
    text = models.TextField(blank=True)


class ResumeExperience(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="experiences")

    company = models.CharField(max_length=150, blank=True)
    role = models.CharField(max_length=150, blank=True)
    duration = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)


class ResumeUGEducation(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="ug_education")

    college = models.CharField(max_length=150, blank=True)
    degree = models.CharField(max_length=150, blank=True)
    branch = models.CharField(max_length=100, blank=True)
    graduated_year = models.CharField(max_length=50, blank=True)
    gpa = models.CharField(max_length=20, blank=True)
    highlights = models.TextField(blank=True)


class ResumeSchoolEducation(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="school_education")

    school_name = models.CharField(max_length=150, blank=True)
    board = models.CharField(max_length=100, blank=True)
    stream = models.CharField(max_length=100, blank=True)
    passing_year = models.CharField(max_length=50, blank=True)
    percentage = models.CharField(max_length=20, blank=True)
    highlights = models.TextField(blank=True)


class ResumeSkill(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="skills")

    name = models.CharField(max_length=100)
    level = models.IntegerField(default=3)
    badge = models.CharField(max_length=50, default="Intermediate")


class ResumeProject(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="projects")

    name = models.CharField(max_length=150, blank=True)
    tech = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    link = models.URLField(blank=True, null=True)
    date = models.CharField(max_length=50, blank=True)


class ResumeCertification(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="certifications")

    name = models.CharField(max_length=150, blank=True)
    issuer = models.CharField(max_length=150, blank=True)
    date = models.CharField(max_length=50, blank=True)
    credential_id = models.CharField(max_length=100, blank=True)
    description = models.TextField(blank=True)


class ResumeLanguage(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="languages")

    language = models.CharField(max_length=100)
    proficiency = models.CharField(max_length=50, default="Intermediate")
    stars = models.IntegerField(default=3)


class ResumeOptionalSection(models.Model):
    resume = models.ForeignKey(Resume, on_delete=models.CASCADE, related_name="optional_sections")

    title = models.CharField(max_length=150)
    content = models.TextField(blank=True)
    section_type = models.CharField(max_length=50, default="custom")


# =========================================================
# SKILL GAP ANALYSIS MODELS - FIXED
# =========================================================

class SkillGapResume(models.Model):
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False
    )

    # ✅ FIXED: Use settings.AUTH_USER_MODEL with the custom User model
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="skill_gap_resumes"
    )

    resume_pdf = models.FileField(
        upload_to="skill_gap_resumes/"
    )

    extracted_text = models.TextField()

    uploaded_at = models.DateTimeField(
        auto_now_add=True
    )

    def __str__(self):
        return str(self.id)


class SkillGapAnalysis(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # ✅ FIXED: Use settings.AUTH_USER_MODEL
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="skill_gap_analyses"
    )

    # ✅ FIXED: Direct import of SkillGapResume
    resume = models.ForeignKey(
        SkillGapResume,
        on_delete=models.CASCADE,
        related_name="skill_gap_results"
    )

    job_title = models.CharField(max_length=255, blank=True)
    company_name = models.CharField(max_length=255, blank=True)
    job_description = models.TextField()

    ats_score = models.IntegerField(default=0)
    match_score = models.IntegerField(default=0)
    gap_score = models.IntegerField(default=0)
    resume_quality_score = models.IntegerField(default=0)

    open_jobs = models.IntegerField(default=0)
    salary_range = models.CharField(max_length=100, blank=True)
    growth_rate = models.CharField(max_length=50, blank=True)

    analyzed_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user} - {self.job_title}"


class ResumeMetric(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="resume_metrics"
    )

    METRIC_TYPES = [
        ('KEYWORD_DENSITY', 'Keyword Density'),
        ('FORMATTING', 'Formatting'),
        ('EXPERIENCE_MATCH', 'Experience Match'),
        ('SOFT_SKILLS', 'Soft Skills'),
        ('ATS_COMPATIBILITY', 'ATS Compatibility'),
        ('RELEVANCE_SCORE', 'Relevance Score'),
    ]

    metric_type = models.CharField(max_length=50, choices=METRIC_TYPES)
    score = models.IntegerField(default=0)
    label = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"{self.metric_type} - {self.score}%"

  
  
class SkillAnalysis(models.Model):
    SKILL_STATUS = [
        ('MATCHED', 'Matched'),
        ('MISSING', 'Missing'),
    ]

    PRIORITY_LEVELS = [
        ('HIGH', 'High'),
        ('MEDIUM', 'Medium'),
        ('LOW', 'Low'),
    ]

    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="skills"
    )

    skill_name = models.CharField(max_length=100)
    status = models.CharField(max_length=20, choices=SKILL_STATUS)
    priority = models.CharField(max_length=20, choices=PRIORITY_LEVELS, null=True, blank=True)
    score = models.IntegerField(default=0)

    def __str__(self):
        return self.skill_name


class JobRoleMatch(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="job_matches"
    )

    role_name = models.CharField(max_length=150)
    match_percentage = models.IntegerField(default=0)
    average_salary = models.CharField(max_length=100, blank=True)
    demand_level = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return self.role_name


class AICareerSuggestion(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="career_suggestions"
    )

    skill_name = models.CharField(max_length=100)
    role_name = models.CharField(max_length=150)
    is_matched = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.skill_name} → {self.role_name}"


class LearningRoadmap(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="learning_roadmaps"
    )

    skill_name = models.CharField(max_length=100)
    emoji = models.CharField(max_length=10, blank=True)
    udemy_link = models.URLField(blank=True, null=True)
    youtube_link = models.URLField(blank=True, null=True)
    google_link = models.URLField(blank=True, null=True)

    def __str__(self):
        return self.skill_name


class ImprovementTip(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="improvement_tips"
    )

    title = models.CharField(max_length=255)
    impact_percentage = models.CharField(max_length=50)
    description = models.TextField(blank=True)

    def __str__(self):
        return self.title


class FocusArea(models.Model):
    PRIORITY_TYPES = [
        ('HIGH', 'High Impact'),
        ('MEDIUM', 'Medium Impact'),
        ('LOW', 'Low Impact'),
    ]

    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="focus_areas"
    )

    title = models.CharField(max_length=255)
    description = models.TextField()
    priority = models.CharField(max_length=20, choices=PRIORITY_TYPES)

    def __str__(self):
        return self.title


class DailyGoal(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="daily_goals"
    )

    title = models.CharField(max_length=255)
    xp_points = models.IntegerField(default=0)
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title


class ResumeQualityMetric(models.Model):
    analysis = models.ForeignKey(
        SkillGapAnalysis,
        on_delete=models.CASCADE,
        related_name="quality_metrics"
    )

    QUALITY_TYPES = [
        ('CLARITY', 'Clarity'),
        ('IMPACT', 'Impact'),
        ('STRUCTURE', 'Structure'),
        ('READABILITY', 'Readability'),
        ('PROFESSIONALISM', 'Professionalism'),
        ('ATS_READINESS', 'ATS Readiness'),
    ]

    metric_type = models.CharField(max_length=50, choices=QUALITY_TYPES)
    score = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.metric_type} - {self.score}%"


class ResumeDetection(models.Model):
    RESUME_TYPE_CHOICES = [
        ('AI_WRITTEN', 'AI Written'),
        ('HUMAN_WRITTEN', 'Human Written'),
        ('HYBRID', 'Hybrid'),
    ]
    
    CONFIDENCE_CHOICES = [
        ('HIGH', 'High'),
        ('MEDIUM', 'Medium'),
        ('LOW', 'Low'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    analysis = models.ForeignKey(
        'SkillGapAnalysis',
        on_delete=models.CASCADE,
        related_name="resume_detections",
        null=True,
        blank=True
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="resume_detections"
    )
    
    resume_type = models.CharField(max_length=20, choices=RESUME_TYPE_CHOICES)
    detection_confidence = models.CharField(max_length=10, choices=CONFIDENCE_CHOICES)
    ai_written_probability = models.IntegerField(default=50)
    human_written_probability = models.IntegerField(default=50)
    
    ai_signals = models.JSONField(default=list, blank=True)
    human_signals = models.JSONField(default=list, blank=True)
    strengths = models.JSONField(default=list, blank=True)
    red_flags = models.JSONField(default=list, blank=True)
    recommendation = models.TextField(blank=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.user} - {self.resume_type} - {self.created_at}"
    
   
    
from django.conf import settings
from django.db import models


class Feedback(models.Model):
    user = models.ForeignKey(
    User,
    on_delete=models.CASCADE,
    related_name="feedbacks"
)

    rating = models.PositiveSmallIntegerField()

    liked = models.TextField(blank=True)

    improve = models.TextField(blank=True)

    submitted_at = models.DateTimeField(auto_now_add=True)

    created_at = models.DateTimeField(auto_now_add=True)



# ---------- add these imports at the top of models.py (skip the ones you already have) ----------
# from datetime import timedelta
# from decimal import Decimal
# from django.core.exceptions import ValidationError   # NOT pydantic_core
# from django.utils import timezone

# ---------- add this once, above the User class ----------

# =========================================================
# SHIFTS  (Timesheet page: General / Early / Late / Rotational)
# =========================================================
class Shift(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="shifts")
    name = models.CharField(max_length=100)
    work_days = models.JSONField(default=list, blank=True)  # 0=Sunday ... 6=Saturday
    is_rotational = models.BooleanField(default=False)
    start_time = models.TimeField()
    end_time = models.TimeField()  # earlier than start_time means overnight
    break_minutes = models.PositiveSmallIntegerField(default=0)
    tz = models.CharField(max_length=50, default="Asia/Kolkata")
    description = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=models.Q(is_delete=False),
            name="uniq_live_shift_name",
        )]

    @property
    def shift_minutes(self):
        start = self.start_time.hour * 60 + self.start_time.minute
        end = self.end_time.hour * 60 + self.end_time.minute
        return (end - start) % 1440

    @property
    def standard_hours(self):
        mins = max(0, self.shift_minutes - self.break_minutes)
        return (Decimal(mins) / Decimal(60)).quantize(Decimal("0.01"))

    def clean(self):
        errors = {}
        if self.start_time == self.end_time:
            errors["end_time"] = "Start time and end time cannot be the same."
        elif self.break_minutes >= self.shift_minutes:
            errors["break_minutes"] = "Break must be shorter than the shift."
        if not isinstance(self.work_days, list):
            errors["work_days"] = "Work days must be a list."
        elif any(not isinstance(d, int) or isinstance(d, bool) or d < 0 or d > 6 for d in self.work_days):
            errors["work_days"] = "Work days must be numbers from 0 (Sunday) to 6 (Saturday)."
        elif len(self.work_days) != len(set(self.work_days)):
            errors["work_days"] = "Duplicate work days are not allowed."
        elif not self.is_rotational and not self.work_days:
            errors["work_days"] = "Select at least one working day."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class TeamManager(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="team_managers")
    name = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=models.Q(is_delete=False),
            name="uniq_live_team_manager",
        )]

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Team(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="teams")
    name = models.CharField(max_length=40)
    lead = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="led_teams")
    manager = models.ForeignKey(TeamManager, on_delete=models.SET_NULL, null=True, blank=True, related_name="teams")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=models.Q(is_delete=False),
            name="uniq_live_team_name",
        )]

    def clean(self):
        errors = {}
        if self.lead_id and self.lead.organization_id != self.organization_id:
            errors["lead"] = "Team lead belongs to a different organization."
        if self.manager_id and self.manager.organization_id != self.organization_id:
            errors["manager"] = "Manager belongs to a different organization."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Timesheet(models.Model):
    STATUS_CHOICES = [("DRAFT", "Draft"), ("SUBMITTED", "Submitted"), ("APPROVED", "Approved"), ("REJECTED", "Rejected")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="timesheets")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="timesheets")
    work_date = models.DateField()
    check_in = models.DateTimeField(null=True, blank=True)
    check_out = models.DateTimeField(null=True, blank=True)
    break_minutes = models.PositiveIntegerField(default=0)
    shift_start = models.TimeField(null=True, blank=True)
    shift_end = models.TimeField(null=True, blank=True)
    standard_hours = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    total_working_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    overtime_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    # Immutable snapshot of the system-calculated values; Reset restores these.
    calculated_check_in = models.DateTimeField(null=True, blank=True)
    calculated_check_out = models.DateTimeField(null=True, blank=True)
    calculated_break_minutes = models.PositiveIntegerField(default=0)
    calculated_standard_hours = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    calculated_working_hours = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    works = models.JSONField(default=list, blank=True)  # task-wise work: [{task, hours, note}]
    calculated_works = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="DRAFT")
    is_edited = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    extra_fields = models.JSONField(default=list, blank=True)
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_timesheets")
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["-work_date"]
        constraints = [models.UniqueConstraint(
            fields=["user", "work_date"], condition=models.Q(is_delete=False),
            name="uniq_live_timesheet_day",
        )]
        indexes = [models.Index(fields=["organization", "work_date"]), models.Index(fields=["organization", "status"])]

    @property
    def is_locked(self):
        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        return self.work_date < monday

    def default_standard_hours(self):
        shift = self.user.shift if self.user_id else None
        return shift.standard_hours if shift else Decimal("0")

    def recalculate(self):
        if self.check_in and self.check_out:
            gross = Decimal(str((self.check_out - self.check_in).total_seconds())) / Decimal(3600)
            worked = max(Decimal("0"), gross - Decimal(self.break_minutes) / Decimal(60))
            std = self.standard_hours if self.standard_hours is not None else self.default_standard_hours()
            self.total_working_hours = worked.quantize(Decimal("0.01"))
            self.overtime_hours = max(Decimal("0"), worked - std).quantize(Decimal("0.01"))
        else:
            self.total_working_hours = Decimal("0.00")
            self.overtime_hours = Decimal("0.00")

    def capture_calculated_values(self):
        """Call whenever the scheduler recalculates the system baseline for this day."""
        self.calculated_check_in = self.check_in
        self.calculated_check_out = self.check_out
        self.calculated_break_minutes = self.break_minutes
        self.calculated_standard_hours = self.standard_hours
        self.calculated_works = list(self.works or [])
        self.recalculate()
        self.calculated_working_hours = self.total_working_hours

    def reset_to_calculated(self):
        # Existing rows created before these snapshot fields were added have no baseline.
        # In that case retain current values instead of wiping the entry.
        if self.calculated_check_in is not None or self.calculated_check_out is not None:
            self.check_in = self.calculated_check_in
            self.check_out = self.calculated_check_out
            self.break_minutes = self.calculated_break_minutes
            self.standard_hours = self.calculated_standard_hours
            self.works = list(self.calculated_works or [])
        self.is_edited = False
        self.recalculate()

    def clean(self):
        errors = {}
        if self.user_id and self.user.organization_id != self.organization_id:
            errors["user"] = "User does not belong to this organization."
        if self.work_date and self.work_date > timezone.localdate() and (self.check_in or self.check_out):
            errors["work_date"] = "Cannot record time for a future day."
        if self.check_out and not self.check_in:
            errors["check_in"] = "Clock in is required with clock out."
        if self.check_in and self.check_out:
            seconds = (self.check_out - self.check_in).total_seconds()
            if seconds <= 0:
                errors["check_out"] = "Clock out must be after clock in."
            elif seconds > 24 * 3600:
                errors["check_out"] = "A day cannot be longer than 24 hours."
            elif self.break_minutes * 60 > seconds:
                errors["break_minutes"] = "Break is longer than the time worked."
        if self.standard_hours is not None and not (Decimal("0") <= self.standard_hours <= Decimal("24")):
            errors["standard_hours"] = "Standard hours must be between 0 and 24."
        if len(self.notes or "") > 500:
            errors["notes"] = "Notes can be at most 500 characters."
        if self.approved_by_id and self.approved_by.organization_id not in (None, self.organization_id):
            errors["approved_by"] = "Approver belongs to a different organization."
        if not isinstance(self.works, list):
            errors["works"] = "Task-wise works must be a list."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        old = Timesheet.objects.filter(pk=self.pk).first() if self.pk else None
        if old is None and self.calculated_check_in is None and self.calculated_check_out is None:
            self.capture_calculated_values()
        if old:
            # Older weeks are immutable: every persisted business field is protected.
            if old.is_locked:
                excluded_fields = {"id", "created_at", "updated_at"}
                changed = any(
                    getattr(old, field.attname) != getattr(self, field.attname)
                    for field in self._meta.concrete_fields
                    if field.name not in excluded_fields
                )
                if changed:
                    raise ValidationError("Locked timesheet cannot be modified or deleted.")
            if self.is_delete and not old.is_delete and (old.status == "APPROVED" or old.is_locked):
                raise ValidationError("Approved or locked timesheet cannot be deleted.")
            edited_fields = ["check_in", "check_out", "break_minutes", "shift_start", "shift_end", "standard_hours", "notes", "works"]
            changed = any(getattr(old, f) != getattr(self, f) for f in edited_fields)
            if old.status == "APPROVED" and changed:
                if old.is_locked:
                    raise ValidationError("Locked timesheet cannot be modified.")
                # Editing an approved current-week row invalidates approval and sends it back for approval.
                self.status = "SUBMITTED"
                self.approved_by = None
                self.approved_at = None
        if not self.organization_id and self.user_id:
            self.organization_id = self.user.organization_id
        if self.status == "APPROVED" and not self.approved_at:
            self.approved_at = timezone.now()
        elif self.status != "APPROVED":
            self.approved_at = None
            self.approved_by = None
        self.recalculate()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user} - {self.work_date}"


class SchedulePlan(models.Model):
    PLAN_TYPES = [("project", "Project work"), ("meeting", "Meeting"), ("training", "Training"), ("visit", "Client visit"), ("shift", "Shift change"), ("other", "Other"), ("holiday", "Holiday")]
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="schedule_plans")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="schedule_plans")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    plan_type = models.CharField(max_length=10, choices=PLAN_TYPES, default="project")
    title = models.CharField(max_length=80)
    note = models.CharField(max_length=300, blank=True)
    is_acknowledged = models.BooleanField(default=False)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="schedule_plans_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["date", "start_time"]
        indexes = [models.Index(fields=["organization", "date"]), models.Index(fields=["user", "date"])]

    @property
    def ends_next_day(self):
        return self.end_time < self.start_time

    @property
    def duration_minutes(self):
        start = self.start_time.hour * 60 + self.start_time.minute
        end = self.end_time.hour * 60 + self.end_time.minute
        return (end - start) % 1440

    def clean(self):
        errors = {}
        if self.user_id and self.user.organization_id != self.organization_id:
            errors["user"] = "User does not belong to this organization."
        if self.created_by_id and self.created_by.organization_id not in (None, self.organization_id):
            errors["created_by"] = "Creator belongs to a different organization."
        if not (self.title or "").strip():
            errors["title"] = "Give the plan a title."
        if self.start_time == self.end_time:
            errors["end_time"] = "Start and end time cannot be the same."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.title = (self.title or "").strip()
        if self.is_acknowledged and not self.acknowledged_at:
            self.acknowledged_at = timezone.now()
        elif not self.is_acknowledged:
            self.acknowledged_at = None
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user} - {self.title} ({self.date})"





# =====================================================
# 1. HOLIDAY SET
# =====================================================

def current_year():
    return timezone.localdate().year


class HolidaySet(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="holiday_sets")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    country = models.CharField(max_length=100, blank=True)
    region = models.CharField(max_length=100, blank=True)
    year = models.PositiveSmallIntegerField(default=current_year)
    created_by = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_holiday_sets"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "name", "country", "region", "year"],
                condition=Q(is_delete=False),
                name="unique_active_holiday_set"
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.year})"


# =====================================================
# 2. HOLIDAY
# =====================================================

class Holiday(models.Model):

    class HolidayType(models.TextChoices):
        NATIONAL = "National", "National"
        REGIONAL = "Regional", "Regional"
        COMPANY = "Company", "Company"

    holiday_set = models.ForeignKey(
        HolidaySet,
        on_delete=models.CASCADE,
        related_name="holidays"
    )
    name = models.CharField(max_length=150)
    date = models.DateField()
    scope = models.CharField(max_length=100, blank=True)
    holiday_type = models.CharField(
        max_length=20,
        choices=HolidayType.choices,
        default=HolidayType.NATIONAL
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(
                fields=["holiday_set", "date", "name"],
                condition=Q(is_delete=False),
                name="unique_active_holiday"
            )
        ]

    def __str__(self):
        return f"{self.name} - {self.date}"


# =====================================================
# 3. HOLIDAY ASSIGNMENT
# =====================================================

class HolidayAssignment(models.Model):

    class AssignmentType(models.TextChoices):
        TEAM = "Team", "Team"
        INDIVIDUAL = "Individual", "Individual"

    class Status(models.TextChoices):
        ACTIVE = "Active", "Active"
        UPCOMING = "Upcoming", "Upcoming"
        EXPIRED = "Expired", "Expired"

    holiday_set = models.ForeignKey(
        HolidaySet,
        on_delete=models.PROTECT,
        related_name="assignments"
    )
    holiday = models.ForeignKey(
        Holiday,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="assignments"
    )
    assignment_type = models.CharField(
        max_length=20,
        choices=AssignmentType.choices
    )
    team = models.ForeignKey(
        "Team",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="holiday_assignments"
    )
    employee = models.ForeignKey(
        "User",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="holiday_assignments"
    )
    holidays = models.ManyToManyField(Holiday, blank=True, related_name="multi_assignments")
    valid_from = models.DateField()
    valid_until = models.DateField()
    note = models.TextField(blank=True)
    assigned_by = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_holiday_assignments"
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE
    )
    is_delete = models.BooleanField(default=False)

    def clean(self):
        if self.valid_until < self.valid_from:
            raise ValidationError(
                "Valid until date cannot be before valid from date."
            )

        if self.assignment_type == self.AssignmentType.TEAM:
            if not self.team or self.employee:
                raise ValidationError(
                    "Select a team only for Team assignment."
                )

        if self.assignment_type == self.AssignmentType.INDIVIDUAL:
            if not self.employee or self.team:
                raise ValidationError(
                    "Select an employee only for Individual assignment."
                )

        if self.holiday and self.holiday.holiday_set_id != self.holiday_set_id:
            raise ValidationError(
                "Selected holiday must belong to the selected holiday set."
            )

        org_id = self.holiday_set.organization_id if self.holiday_set_id else None
        target = self.team or self.employee
        if org_id and target and target.organization_id != org_id:
            raise ValidationError("Team or employee belongs to a different organization.")

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        target = self.team or self.employee
        return f"{self.holiday_set.name} - {target}"


@receiver(m2m_changed, sender=HolidayAssignment.holidays.through)
def check_assigned_holidays(sender, instance, action, reverse, pk_set, **kwargs):
    if action == "pre_add" and not reverse:
        if Holiday.objects.filter(pk__in=pk_set).exclude(holiday_set_id=instance.holiday_set_id).exists():
            raise ValidationError("Holidays must belong to the selected holiday set.")


# =====================================================
# 4. PERMISSION REQUEST
# =====================================================

class PermissionRequest(models.Model):

    class Status(models.TextChoices):
        PENDING = "Pending", "Pending"
        APPROVED = "Approved", "Approved"
        REJECTED = "Rejected", "Rejected"
        CHANGES_REQUESTED = "Changes Requested", "Changes Requested"

    class Reason(models.TextChoices):
        DOCTOR = "Doctor appointment", "Doctor appointment"
        PERSONAL = "Personal work", "Personal work"
        BANK = "Bank work", "Bank work"
        SCHOOL = "School meeting", "School meeting"
        OTHER = "Other", "Other"

    employee = models.ForeignKey(
        "User",
        on_delete=models.CASCADE,
        related_name="permission_requests"
    )
    permission_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    duration_hours = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0
    )
    reason = models.CharField(
        max_length=100,
        choices=Reason.choices
    )
    additional_details = models.TextField(blank=True)
    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.PENDING
    )
    approver = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="permission_approvals"
    )
    manager_comment = models.TextField(blank=True)
    applied_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    is_delete = models.BooleanField(default=False)

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError(
                "End time must be later than start time."
            )

        if self.employee_id and self.approver_id:
            if self.employee_id == self.approver_id:
                raise ValidationError(
                    "Employee cannot approve their own permission request."
                )

        if self.employee_id and self.approver_id:
            if self.approver.organization_id not in (None, self.employee.organization_id):
                raise ValidationError("Approver belongs to a different organization.")

    def save(self, *args, **kwargs):
        if self.start_time and self.end_time:
            start = (
                self.start_time.hour * 60
                + self.start_time.minute
            )
            end = (
                self.end_time.hour * 60
                + self.end_time.minute
            )
            self.duration_hours = (Decimal(end - start) / Decimal(60)).quantize(Decimal("0.01"))

        if self.status != self.Status.PENDING and not self.reviewed_at:
            self.reviewed_at = timezone.now()

        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee} - {self.permission_date}"


# =====================================================
# 5. COMPLIANCE DOCUMENT
# =====================================================

def validate_document_size(file):
    if file.size > 10 * 1024 * 1024:
        raise ValidationError("Document size must not exceed 10 MB.")


class ComplianceDocument(models.Model):

    employee = models.ForeignKey(
        "User",
        on_delete=models.CASCADE,
        related_name="compliance_documents"
    )
    reference_number = models.CharField(
        max_length=30,
        unique=True,
        blank=True
    )
    document_type = models.CharField(max_length=150)
    document_name = models.CharField(max_length=255)
    file = models.FileField(
        upload_to="compliance_documents/%Y/%m/",
        validators=[
            FileExtensionValidator(
                allowed_extensions=["pdf", "jpg", "jpeg", "png"]
            ),
            validate_document_size
        ]
    )
    file_size = models.PositiveBigIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_compliance_documents"
    )
    uploaded_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        if self.file:
            self.file_size = self.file.size

        if not self.reference_number:
            self.reference_number = (
                f"DOC-{uuid.uuid4().hex[:10].upper()}"
            )

        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.document_type} - {self.employee}"
from django.db import models
from django.conf import settings


class PayslipTemplate(models.Model):
    CALCULATION_TYPES = [
        ("fixed", "Fixed Amount"),
        ("percent", "Percentage"),
        ("quantity", "Quantity × Rate"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="payslip_templates")
    title = models.CharField(max_length=100)
    description = models.TextField(blank=True)

    # Earnings and deductions configuration
    earnings = models.JSONField(default=list, blank=True)
    deductions = models.JSONField(default=list, blank=True)

    example = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title


class PayslipType(models.Model):
    """Organization-scoped payslip categories (for example Monthly or Final)."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, blank=True, related_name="payslip_types")
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=models.Q(is_active=True),
            name="uniq_active_payslip_type_org_name")]

    def __str__(self):
        return self.name

class PaySlip(models.Model):
    STATUS_CHOICES = [
        ("PENDING", "Pending"),
        ("GENERATED", "Generated"),
        ("APPROVED", "Approved"),
        ("REJECTED", "Rejected"),
    ]

    user = models.ForeignKey(
        "User",
        on_delete=models.CASCADE,
        related_name="payslips"
    )

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="payslips")
    payslip_type = models.ForeignKey(PayslipType, on_delete=models.SET_NULL, null=True, blank=True, related_name="payslips")
    template = models.ForeignKey(
        PayslipTemplate,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payslips"
    )

    salary_month = models.PositiveSmallIntegerField()
    salary_year = models.PositiveIntegerField()

    basic_salary = models.DecimalField(
        max_digits=12, decimal_places=2, default=0
    )
    gross_salary = models.DecimalField(
        max_digits=12, decimal_places=2, default=0
    )
    total_deductions = models.DecimalField(
        max_digits=12, decimal_places=2, default=0
    )
    net_salary = models.DecimalField(
        max_digits=12, decimal_places=2, default=0
    )

    # Detailed earnings and deductions for each payslip
    earnings = models.JSONField(default=list, blank=True)
    deductions = models.JSONField(default=list, blank=True)

    payment_date = models.DateField(null=True, blank=True)
    payslip_file = models.FileField(
        upload_to="payslips/",
        null=True,
        blank=True
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="PENDING"
    )

    remarks = models.TextField(blank=True)
    calculation_inputs = models.JSONField(default=dict, blank=True)  # hours, rates, days for this month
    approval_status = models.CharField(max_length=20, default="Pending approval")
    email_status = models.CharField(max_length=20, default="Not Sent")
    payslip_number = models.CharField(max_length=40, blank=True)

    approved_by = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_payslips"
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "salary_month", "salary_year"],
                name="unique_user_payslip_per_month"
            )
        ]

    def clean(self):
        if self.template_id and self.user_id and self.template.organization_id != self.user.organization_id:
            raise ValidationError({"template": "Template belongs to a different organization."})

        if self.payslip_type_id and self.payslip_type.organization_id not in (None, self.user.organization_id):
            raise ValidationError({"payslip_type": "Payslip type belongs to a different organization."})

    def save(self, *args, **kwargs):
        self.organization_id = self.user.organization_id
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user} - {self.salary_month}/{self.salary_year}"
    
from django.db import models
from django.conf import settings


class PerformanceReviewCycle(models.Model):
    CYCLE_TYPES = [
        ("WEEKLY", "Weekly"),
        ("MONTHLY", "Monthly"),
        ("QUARTERLY", "Quarterly"),
        ("HALF_YEARLY", "Half-Yearly"),
        ("YEARLY", "Yearly"),
    ]

    STATUS_CHOICES = [
        ("DRAFT", "Draft"),
        ("ACTIVE", "Active"),
        ("COMPLETED", "Completed"),
        ("ARCHIVED", "Archived"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="performance_review_cycles")
    name = models.CharField(max_length=150)
    cycle_type = models.CharField(max_length=50)  # custom review types allowed

    start_date = models.DateField()
    end_date = models.DateField()
    deadline = models.DateField(null=True, blank=True)

    reviewer = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="performance_cycles"
    )

    reviewer_label = models.CharField(max_length=150, blank=True)  # "People Managers"
    teams = models.ManyToManyField("Team", blank=True, related_name="review_cycles")
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="DRAFT"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        self.status = (self.status or "DRAFT").upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class PerformanceCriteria(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="performance_criteria")
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)

    teams = models.ManyToManyField("Team", blank=True, related_name="performance_criteria")
    order = models.PositiveSmallIntegerField(default=0)
    is_required = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class PerformanceReview(models.Model):
    STATUS_CHOICES = [
        ("DRAFT", "Draft"),
        ("PENDING", "Pending"),
        ("COMPLETED", "Completed"),
    ]

    cycle = models.ForeignKey(
        PerformanceReviewCycle,
        on_delete=models.CASCADE,
        related_name="reviews",
        null=True,
        blank=True
    )

    employee = models.ForeignKey(
        "User",
        on_delete=models.CASCADE,
        related_name="performance_reviews"
    )

    reviewer = models.ForeignKey(
        "User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="given_performance_reviews"
    )

    achievements = models.TextField(blank=True)
    strengths = models.TextField(blank=True)
    feedback = models.TextField(blank=True)
    improvement = models.TextField(blank=True)

    review_type = models.CharField(max_length=50, blank=True)
    feedback_fields = models.JSONField(default=list, blank=True)  # [{id, label, value}]
    goals = models.JSONField(default=list, blank=True)
    ratings = models.JSONField(default=dict, blank=True)

    overall_rating = models.DecimalField(
        max_digits=3,
        decimal_places=1,
        null=True,
        blank=True
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="DRAFT"
    )

    review_date = models.DateField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["cycle", "employee"],
                name="unique_employee_review_per_cycle"
            )
        ]

    def clean(self):
        org_id = self.employee.organization_id if self.employee_id else None
        if self.cycle_id and self.cycle.organization_id != org_id:
            raise ValidationError({"cycle": "Cycle belongs to a different organization."})
        if self.reviewer_id and self.reviewer.organization_id not in (None, org_id):
            raise ValidationError({"reviewer": "Reviewer belongs to a different organization."})

    def save(self, *args, **kwargs):
        self.status = (self.status or "DRAFT").upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee} - {self.cycle}"


class PerformanceReviewQuestion(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, related_name="performance_review_questions")
    criteria = models.ForeignKey(
        PerformanceCriteria,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="questions"
    )

    question = models.TextField()
    is_required = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.question
    
# =====================================================================
# GOALS REVIEW  +  JOB PORTAL  MODELS
# models.py-oda kadaisila paste pannunga (existing imports podhum:
# models, ValidationError, timezone, Q, Decimal, uuid)
# =====================================================================


# =====================================================================
# GOALS REVIEW
# =====================================================================
class Goal(models.Model):
    TYPE_CHOICES = [("Individual", "Individual"), ("Team", "Team")]
    CATEGORY_CHOICES = [
        ("Performance", "Performance"),
        ("Growth", "Growth"),
        ("Development", "Development"),
        ("Business", "Business"),
    ]
    STATUS_CHOICES = [
        ("Not Started", "Not Started"),
        ("On Track", "On Track"),
        ("At Risk", "At Risk"),
        ("Completed", "Completed"),
    ]
    # Form-la Auto / On Track / At Risk mattum thaan override pannalaam
    OVERRIDE_CHOICES = [("On Track", "On Track"), ("At Risk", "At Risk")]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="goals")
    code = models.CharField(max_length=20, blank=True, editable=False)  # G-001
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    employee = models.ForeignKey(User, on_delete=models.CASCADE, related_name="goals")
    department = models.CharField(max_length=150, blank=True)
    goal_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default="Individual")
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default="Performance")

    target = models.CharField(max_length=255, blank=True)   # "Reduce response time to 560ms"
    actual = models.CharField(max_length=255, blank=True)   # "In progress" / "Target achieved"
    progress = models.PositiveSmallIntegerField(default=0)  # 0-100
    status_override = models.CharField(max_length=20, choices=OVERRIDE_CHOICES, null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="Not Started")  # stored copy of computed_status

    due_date = models.DateField()

    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="goals_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["due_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "code"],
                condition=Q(is_delete=False) & ~Q(code=""),
                name="uniq_live_goal_code",
            )
        ]
        indexes = [
            models.Index(fields=["organization", "due_date"]),
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["employee", "due_date"]),
        ]

    # ---- status logic (frontend computedStatus()-oda same) ----
    @property
    def computed_status(self):
        if self.progress >= 100:
            return "Completed"
        if self.progress <= 0:
            return "Not Started"
        if self.status_override in ("On Track", "At Risk"):
            return self.status_override
        if self.due_date and self.due_date < timezone.localdate():
            return "At Risk"
        return "At Risk" if self.status == "At Risk" else "On Track"

    # ---- period helpers (Review Period filter: "Dec 2026" / "Q4 2026") ----
    @property
    def period_month(self):
        return self.due_date.strftime("%b %Y")

    @property
    def period_quarter(self):
        return f"Q{(self.due_date.month - 1) // 3 + 1} {self.due_date.year}"

    def _next_code(self):
        last = (
            Goal.objects.filter(organization_id=self.organization_id)
            .exclude(code="")
            .order_by("-id")
            .values_list("code", flat=True)
            .first()
        )
        try:
            n = int(last.split("-")[1]) + 1 if last else 1
        except (ValueError, IndexError):
            n = Goal.objects.filter(organization_id=self.organization_id).count() + 1
        return f"G-{n:03d}"

    def clean(self):
        errors = {}
        if self.employee_id and self.employee.organization_id != self.organization_id:
            errors["employee"] = "Employee does not belong to this organization."
        if not (self.title or "").strip():
            errors["title"] = "Goal title is required."
        if not 0 <= (self.progress or 0) <= 100:
            errors["progress"] = "Progress must be between 0 and 100."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.title = (self.title or "").strip()
        if not self.organization_id and self.employee_id:
            self.organization_id = self.employee.organization_id
        if not self.department and self.employee_id:
            self.department = self.employee.department
        if not self.code:
            self.code = self._next_code()
        self.status = self.computed_status
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.title}"


class GoalKeyResult(models.Model):
    goal = models.ForeignKey(Goal, on_delete=models.CASCADE, related_name="key_results")
    title = models.CharField(max_length=255)
    done = models.BooleanField(default=False)
    order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.title


class GoalProgressUpdate(models.Model):
    """
    Frontend-la irukkura 'updates' (Recent updates) + 'progressHistory'
    rendu-m inge oru table-la. Percentage change illaama text update-um podalaam
    (previous/new null).
    """
    goal = models.ForeignKey(Goal, on_delete=models.CASCADE, related_name="progress_updates")
    description = models.TextField()
    previous_percentage = models.PositiveSmallIntegerField(null=True, blank=True)
    new_percentage = models.PositiveSmallIntegerField(null=True, blank=True)
    updated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="goal_progress_updates")
    updated_by_role = models.CharField(max_length=50, blank=True)  # "Super Admin" etc.
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def clean(self):
        for f in ("previous_percentage", "new_percentage"):
            v = getattr(self, f)
            if v is not None and not 0 <= v <= 100:
                raise ValidationError({f: "Percentage must be between 0 and 100."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.goal.code}: {self.previous_percentage}% → {self.new_percentage}%"


class GoalComment(models.Model):
    goal = models.ForeignKey(Goal, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="goal_comments")
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.author} on {self.goal.code}"


class GoalReviewCycle(models.Model):
    """Reviews tab-la 'Review Cycle - Q4 2026, Current stage: Manager Review'."""
    STAGE_CHOICES = [
        ("GOAL_SETTING", "Goal Setting"),
        ("PROGRESS_TRACKING", "Progress Tracking"),
        ("SELF_REVIEW", "Employee Self-Review"),
        ("MANAGER_REVIEW", "Manager Review"),
        ("CLOSED", "Goal Cycle Closed"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="goal_review_cycles")
    name = models.CharField(max_length=100)  # "Q4 2026"
    start_date = models.DateField()
    end_date = models.DateField()
    current_stage = models.CharField(max_length=20, choices=STAGE_CHOICES, default="GOAL_SETTING")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["-start_date"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=Q(is_delete=False),
            name="uniq_live_goal_cycle_name",
        )]

    def clean(self):
        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "End date cannot be before start date."})

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.get_current_stage_display()})"


class GoalReviewQuestion(models.Model):
    """Super Admin edit/add/delete pannura review questions (frontend: lernevo-goal-review-questions)."""
    SECTION_CHOICES = [("self", "Employee Self-Review"), ("manager", "Manager Review")]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="goal_review_questions")
    section = models.CharField(max_length=10, choices=SECTION_CHOICES)
    label = models.CharField(max_length=500)
    placeholder = models.CharField(max_length=255, blank=True, default="Write your response...")
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["section", "order", "id"]

    def save(self, *args, **kwargs):
        self.label = (self.label or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"[{self.section}] {self.label}"


class GoalReview(models.Model):
    FINAL_STATUS_CHOICES = [
        ("Achieved", "Achieved"),
        ("Partially Achieved", "Partially Achieved"),
        ("Not Achieved", "Not Achieved"),
        ("Cancelled / Revised", "Cancelled / Revised"),
    ]

    goal = models.OneToOneField(Goal, on_delete=models.CASCADE, related_name="review")
    cycle = models.ForeignKey(GoalReviewCycle, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviews")
    reviewer = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="goal_reviews_given")

    rating = models.PositiveSmallIntegerField(default=4)
    final_status = models.CharField(max_length=30, choices=FINAL_STATUS_CHOICES, blank=True)

    self_submitted = models.BooleanField(default=False)
    self_submitted_at = models.DateTimeField(null=True, blank=True)
    manager_submitted = models.BooleanField(default=False)
    manager_submitted_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        if not 1 <= (self.rating or 0) <= 5:
            raise ValidationError({"rating": "Rating must be between 1 and 5."})

    def save(self, *args, **kwargs):
        if self.final_status == "Completed":
            self.final_status = "Achieved"
        elif self.final_status in ("On Track", "At Risk", "Not Started"):
            self.final_status = ""
        now = timezone.now()
        if self.self_submitted and not self.self_submitted_at:
            self.self_submitted_at = now
        if self.manager_submitted and not self.manager_submitted_at:
            self.manager_submitted_at = now
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Review - {self.goal}"


class GoalReviewAnswer(models.Model):
    review = models.ForeignKey(GoalReview, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(GoalReviewQuestion, on_delete=models.SET_NULL, null=True, blank=True, related_name="answers")
    # Question later delete/edit aanaalum answer-oda question text safe-a irukkum
    question_label = models.CharField(max_length=500, blank=True)
    section = models.CharField(max_length=10, choices=GoalReviewQuestion.SECTION_CHOICES)
    answer = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["review", "question"], condition=Q(question__isnull=False),
            name="uniq_review_question_answer",
        )]

    def save(self, *args, **kwargs):
        if self.question_id and not self.question_label:
            self.question_label = self.question.label
            self.section = self.section or self.question.section
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.review} - {self.question_label[:40]}"


# =====================================================================
# JOB PORTAL
# =====================================================================
class JobPortalOption(models.Model):
    """
    Frontend-la pencil icon-la edit panra lists:
    department, type, workMode, level, shift, payFreq  (+ work_days, probation)
    """
    KIND_CHOICES = [
        ("department", "Department"),
        ("type", "Job type"),
        ("work_mode", "Work mode"),
        ("level", "Level"),
        ("shift", "Shift"),
        ("pay_freq", "Payment period"),
        ("work_days", "Working days"),
        ("probation", "Probation"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="job_portal_options")
    kind = models.CharField(max_length=20, choices=KIND_CHOICES)
    value = models.CharField(max_length=100)
    order = models.PositiveSmallIntegerField(default=0)
    is_locked = models.BooleanField(default=False)  # rename/remove panna koodaadhu
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["kind", "order", "id"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "kind", "value"], condition=Q(is_delete=False),
            name="uniq_live_job_option",
        )]

    def save(self, *args, **kwargs):
        self.value = (self.value or "").strip()
        if not self.value:
            raise ValidationError({"value": "Option value is required."})
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.kind}: {self.value}"


class JobPortalSettings(models.Model):
    """Header title/sub, theme, stat card labels (defaultUi)."""
    organization = models.OneToOneField(Organization, on_delete=models.CASCADE, related_name="job_portal_settings")
    title = models.CharField(max_length=150, default="Manage every vacancy in one place")
    sub = models.CharField(max_length=255, default="Create openings, track who applied, and see which applicants already work in the company.")
    theme = models.CharField(max_length=30, default="blue")
    labels = models.JSONField(default=dict, blank=True)  # {total, open, closing, applications, employees}
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Job portal settings - {self.organization}"


class JobVacancy(models.Model):
    STATUS_CHOICES = [("Open", "Open"), ("Closed", "Closed"), ("Draft", "Draft")]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="job_vacancies")
    code = models.CharField(max_length=20, blank=True, editable=False)  # JD-101

    # Step 1 - Role
    title = models.CharField(max_length=255)
    department = models.CharField(max_length=150, blank=True)
    location = models.CharField(max_length=150, blank=True)
    work_mode = models.CharField(max_length=30, default="On-site")
    job_type = models.CharField(max_length=30, default="Full-time")
    level = models.CharField(max_length=30, default="Mid")
    openings = models.PositiveSmallIntegerField(default=1)
    manager = models.CharField(max_length=150, blank=True)  # hiring manager name

    # Step 2 - Requirements
    exp_min = models.PositiveSmallIntegerField(default=0)
    exp_max = models.PositiveSmallIntegerField(default=2)
    qualification = models.CharField(max_length=255, blank=True)
    skills = models.JSONField(default=list, blank=True)  # ["React.js", "CSS"]
    description = models.TextField(blank=True)

    # Step 3 - Pay
    currency = models.CharField(max_length=3, default="INR")
    pay_freq = models.CharField(max_length=50, default="Monthly")
    sal_min = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    sal_max = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    # Step 4 - Schedule
    shift = models.CharField(max_length=30, default="Day")
    hours_per_week = models.PositiveSmallIntegerField(default=40)
    work_days = models.CharField(max_length=30, default="Mon–Fri")

    # Step 5 - Publish
    posted_on = models.DateField(default=timezone.localdate)
    deadline = models.DateField(null=True, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    probation = models.CharField(max_length=30, default="3 months")
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="Open")
    urgent = models.BooleanField(default=False)
    internal_open = models.BooleanField(default=True)  # current employees apply panna allow

    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="job_vacancies_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["-posted_on", "-id"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "code"],
            condition=Q(is_delete=False) & ~Q(code=""),
            name="uniq_live_vacancy_code",
        )]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "deadline"]),
        ]

    @property
    def days_left(self):
        return (self.deadline - timezone.localdate()).days if self.deadline else None

    @property
    def applicant_count(self):
        return self.applicants.filter(is_delete=False).count()

    def _next_code(self):
        last = (
            JobVacancy.objects.filter(organization_id=self.organization_id)
            .exclude(code="")
            .order_by("-id")
            .values_list("code", flat=True)
            .first()
        )
        try:
            n = int(last.split("-")[1]) + 1 if last else 101
        except (ValueError, IndexError):
            n = 101 + JobVacancy.objects.filter(organization_id=self.organization_id).count()
        return f"JD-{n}"

    def clean(self):
        errors = {}
        if not (self.title or "").strip():
            errors["title"] = "Job title is required."
        if self.exp_max < self.exp_min:
            errors["exp_max"] = "Maximum experience cannot be less than minimum."
        if self.sal_max < self.sal_min:
            errors["sal_max"] = "Maximum pay cannot be less than minimum."
        if self.openings < 1:
            errors["openings"] = "At least one opening is required."
        if self.deadline and self.deadline < self.posted_on:
            errors["deadline"] = "Deadline cannot be before the posted date."
        if not isinstance(self.skills, list):
            errors["skills"] = "Skills must be a list."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.title = (self.title or "").strip()
        if not self.code:
            self.code = self._next_code()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.title}"


class JobApplicant(models.Model):
    STATUS_CHOICES = [
        ("Applied", "Applied"),
        ("Shortlisted", "Shortlisted"),
        ("Hired", "Hired"),
        ("Rejected", "Rejected"),
    ]

    vacancy = models.ForeignKey(JobVacancy, on_delete=models.CASCADE, related_name="applicants")

    name = models.CharField(max_length=150)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    experience = models.DecimalField(max_digits=4, decimal_places=1, default=0)  # years
    expected_pay = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)  # vacancy currency-la
    notice_period = models.CharField(max_length=50, default="30 days")

    # Current employee-aa irundha
    is_employee = models.BooleanField(default=False)
    employee = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="job_applications")
    emp_id = models.CharField(max_length=30, blank=True)
    designation = models.CharField(max_length=150, blank=True)
    department = models.CharField(max_length=150, blank=True)
    tenure = models.CharField(max_length=30, blank=True)  # "2 yrs"

    resume = models.FileField(
        upload_to="job_applicants/%Y/%m/",
        null=True, blank=True,
        validators=[FileExtensionValidator(allowed_extensions=["pdf", "doc", "docx"]), validate_document_size],
    )

    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="Applied")
    applied_on = models.DateField(default=timezone.localdate)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["-applied_on", "-id"]
        indexes = [models.Index(fields=["vacancy", "status"])]

    def clean(self):
        errors = {}
        if not (self.name or "").strip():
            errors["name"] = "Applicant name is required."
        if self.is_employee and not (self.employee_id or self.emp_id):
            errors["emp_id"] = "Employee ID is required for current employees."
        if self.employee_id and self.vacancy_id and self.employee.organization_id != self.vacancy.organization_id:
            errors["employee"] = "Employee belongs to a different organization."
        if self.is_employee and self.vacancy_id and not self.vacancy.internal_open:
            errors["is_employee"] = "This vacancy is not open to internal employees."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        if self.employee_id:
            self.is_employee = True
            self.emp_id = self.emp_id or (self.employee.user_code or "")
            self.department = self.department or self.employee.department
            self.designation = self.designation or self.employee.designation
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} → {self.vacancy.code} ({self.status})"
    

# =====================================================================
# ONBOARDING
# =====================================================================
class OnboardingEmployee(models.Model):
    """Oru new joiner (offer accept panna naal-la irundhu joined aagura varai)."""
    STATUS_CHOICES = [
        ("In Progress", "In Progress"),
        ("Ready to Join", "Ready to Join"),
        ("Action Required", "Action Required"),
        ("Documents Pending", "Documents Pending"),
        ("On Hold", "On Hold"),
        ("Joined", "Joined"),
    ]
    STAGE_CHOICES = [
        ("Offer Accepted", "Offer Accepted"),
        ("Pre-boarding", "Pre-boarding"),
        ("Documents", "Documents"),
        ("Ready to Join", "Ready to Join"),
    ]
    EMPLOYMENT_CHOICES = [
        ("Full-time", "Full-time"), ("Part-time", "Part-time"),
        ("Internship", "Internship"), ("Contract", "Contract"),
    ]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="onboarding_employees")
    # Join aana apram real User-oda link pannalaam
    user = models.OneToOneField(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="onboarding_record")

    name = models.CharField(max_length=150)
    email = models.EmailField()
    phone = models.CharField(max_length=25, blank=True)
    position = models.CharField(max_length=150, blank=True)
    department = models.CharField(max_length=150, blank=True)
    manager = models.CharField(max_length=150, blank=True)
    manager_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="onboarding_reports")
    hr_owner = models.CharField(max_length=150, default="People Operations")
    location = models.CharField(max_length=100, blank=True)
    employment_type = models.CharField(max_length=20, choices=EMPLOYMENT_CHOICES, default="Full-time")
    joining_date = models.DateField()

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="In Progress")
    stage = models.CharField(max_length=20, choices=STAGE_CHOICES, default="Offer Accepted")
    progress = models.PositiveSmallIntegerField(default=0)  # 0-100, checklist-la irundhu calculate aagum

    # Quick actions
    welcome_sent_on = models.DateField(null=True, blank=True)
    last_reminder_on = models.DateField(null=True, blank=True)
    it_assigned_industry = models.CharField(max_length=50, blank=True)  # "IT & Technology" etc.

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["joining_date", "name"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "email"], condition=Q(is_delete=False),
            name="uniq_live_onboarding_email",
        )]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "joining_date"]),
        ]

    def recalculate_progress(self, save=True):
        """Frontend updateTask() logic: 100% aana 'Ready to Join'."""
        tasks = self.tasks.all()
        total = tasks.count()
        self.progress = round(tasks.filter(done=True).count() / total * 100) if total else 0
        if self.status != "Joined" and self.status != "On Hold":
            if self.progress == 100:
                self.status, self.stage = "Ready to Join", "Ready to Join"
            else:
                if self.status == "Ready to Join":
                    self.status = "In Progress"
                if self.stage == "Ready to Join":
                    self.stage = "Pre-boarding"
        if save:
            self.save(update_fields=["progress", "status", "stage", "updated_at"])

    def clean(self):
        errors = {}
        if not (self.name or "").strip():
            errors["name"] = "Name is required."
        if not 0 <= (self.progress or 0) <= 100:
            errors["progress"] = "Progress must be between 0 and 100."
        if self.user_id and self.user.organization_id != self.organization_id:
            errors["user"] = "User belongs to a different organization."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.email = (self.email or "").strip().lower()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.position})"


class OnboardingTask(models.Model):
    """Pre-boarding checklist item."""
    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=255)
    owner = models.CharField(max_length=150, default="People Operations")
    due_date = models.DateField(null=True, blank=True)
    done = models.BooleanField(default=False)
    done_at = models.DateTimeField(null=True, blank=True)
    order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "id"]

    def save(self, *args, **kwargs):
        self.title = (self.title or "").strip()
        if not self.title:
            raise ValidationError({"title": "Task title is required."})
        if self.done and not self.done_at:
            self.done_at = timezone.now()
        elif not self.done:
            self.done_at = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee.name} - {self.title}"


class OnboardingDocumentType(models.Model):
    """Document Verification tab-la manage panra types (Offer Letter, Personal ID...)."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="onboarding_document_types")
    name = models.CharField(max_length=150)
    required = models.BooleanField(default=True)
    archived = models.BooleanField(default=False)  # records irundha delete bathila archive
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=Q(archived=False),
            name="uniq_live_onboarding_doc_type",
        )]

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        if not self.name:
            raise ValidationError({"name": "Document type name is required."})
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class OnboardingDocument(models.Model):
    STATUS_CHOICES = [
        ("Not Submitted", "Not Submitted"),
        ("Pending", "Pending"),
        ("Submitted", "Submitted"),
        ("Under Verification", "Under Verification"),
        ("Verified", "Verified"),
        ("Rejected", "Rejected"),
    ]

    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, related_name="documents")
    document_type = models.ForeignKey(OnboardingDocumentType, on_delete=models.SET_NULL, null=True, blank=True, related_name="documents")
    name = models.CharField(max_length=150)  # type rename aanaalum record-la name irukkum
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="Pending")

    file = models.FileField(
        upload_to="onboarding_documents/%Y/%m/", null=True, blank=True,
        validators=[FileExtensionValidator(allowed_extensions=["pdf", "jpg", "jpeg", "png"]), validate_document_size],
    )
    filename = models.CharField(max_length=255, blank=True)
    file_size = models.PositiveBigIntegerField(default=0)
    submitted_at = models.DateTimeField(null=True, blank=True)

    verified_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="verified_onboarding_documents")
    verified_at = models.DateTimeField(null=True, blank=True)
    remarks = models.CharField(max_length=300, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]

    @property
    def is_pending(self):
        """Frontend isPendingDoc(): Verified/Submitted/Under Verification thavira ellam pending."""
        return self.status not in ("Verified", "Submitted", "Under Verification")

    def clean(self):
        # Frontend rule: upload illama Verified pannakoodaadhu
        if self.status == "Verified" and not self.file:
            raise ValidationError({"status": "Upload a document before marking it Verified."})

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        if not self.name and self.document_type_id:
            self.name = self.document_type.name
        if self.file:
            self.file_size = self.file.size
            self.filename = self.filename or getattr(self.file, "name", "").split("/")[-1]
            if not self.submitted_at:
                self.submitted_at = timezone.now()
        if self.status == "Verified" and not self.verified_at:
            self.verified_at = timezone.now()
        elif self.status != "Verified":
            self.verified_at = None
            self.verified_by = None
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee.name} - {self.name} ({self.status})"


class OrientationTemplate(models.Model):
    """Reusable session (Company introduction, HR policies...). day=0 joining day, apram working days."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="orientation_templates")
    name = models.CharField(max_length=200)
    day_offset = models.PositiveSmallIntegerField(default=0)  # Sat/Sun skip panni working day +N
    start_time = models.TimeField()
    end_time = models.TimeField()
    owner = models.CharField(max_length=150, default="People Operations")
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["day_offset", "start_time", "order"]

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError({"end_time": "End time must be after start time."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class OrientationSession(models.Model):
    MODE_CHOICES = [("In person", "In person"), ("Online", "Online"), ("Hybrid", "Hybrid")]
    STATUS_CHOICES = [("Scheduled", "Scheduled"), ("Completed", "Completed"), ("Cancelled", "Cancelled")]

    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, related_name="orientations")
    template = models.ForeignKey(OrientationTemplate, on_delete=models.SET_NULL, null=True, blank=True, related_name="sessions")
    name = models.CharField(max_length=200)
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    owner = models.CharField(max_length=150, default="People Operations")
    mode = models.CharField(max_length=20, choices=MODE_CHOICES, default="In person")
    note = models.CharField(max_length=300, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="Scheduled")
    # Scheduler page-la 'training' plan-a create aanadha link
    schedule_plan = models.OneToOneField("SchedulePlan", on_delete=models.SET_NULL, null=True, blank=True, related_name="orientation_session")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date", "start_time"]
        constraints = [models.UniqueConstraint(
            fields=["employee", "name", "date"], name="uniq_orientation_per_day",
        )]

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError({"end_time": "Session end time must be after the start time."})

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee.name} - {self.name} ({self.date})"


class OnboardingSetupTemplate(models.Model):
    """Setup tab: industry-wise plan (IT & Technology, Manufacturing, Healthcare, Retail & Operations)."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="onboarding_setup_templates")
    industry = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["industry", "order", "id"]

    def __str__(self):
        return f"{self.industry}: {self.title}"


class OnboardingSetupItem(models.Model):
    STATUS_CHOICES = [("Pending", "Pending"), ("In Progress", "In Progress"), ("Done", "Done")]

    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, related_name="setup_items")
    template = models.ForeignKey(OnboardingSetupTemplate, on_delete=models.SET_NULL, null=True, blank=True, related_name="items")
    industry = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="Pending")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["industry", "id"]
        constraints = [models.UniqueConstraint(
            fields=["employee", "industry", "title"], name="uniq_setup_item_per_employee",
        )]

    def __str__(self):
        return f"{self.employee.name} - {self.title} ({self.status})"


class OnboardingMessage(models.Model):
    """Welcome email / reminder log (frontend onSendMessage)."""
    TYPE_CHOICES = [("welcome", "Welcome email"), ("reminder", "Reminder")]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="onboarding_messages")
    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, related_name="messages")
    message_type = models.CharField(max_length=10, choices=TYPE_CHOICES)
    to_email = models.EmailField()
    subject = models.CharField(max_length=255)
    body = models.TextField()
    sent_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="onboarding_messages_sent")
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sent_at"]

    def __str__(self):
        return f"{self.message_type} → {self.to_email}"


class OnboardingActivity(models.Model):
    """Dashboard 'Recent activity' + profile audit notes."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="onboarding_activities")
    employee = models.ForeignKey(OnboardingEmployee, on_delete=models.CASCADE, null=True, blank=True, related_name="activities")
    title = models.CharField(max_length=300)
    is_note = models.BooleanField(default=False)  # HR audit note
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="onboarding_activities")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "-created_at"])]

    def __str__(self):
        return self.title


# =====================================================================
# OFFBOARDING
# =====================================================================
class OffboardingChecklistItem(models.Model):
    """Clearance checklist definition (Laptop returned, Access revoked...)."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="offboarding_checklist_items")
    key = models.CharField(max_length=40)  # itAssets, access, knowledge, finance, documents, exitInterview
    label = models.CharField(max_length=200)
    owner = models.CharField(max_length=50, default="HR")  # IT / Manager / Finance / HR
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "key"], name="uniq_offboarding_item_key",
        )]

    def __str__(self):
        return self.label


class OffboardingCase(models.Model):
    EXIT_TYPE_CHOICES = [
        ("Resignation", "Resignation"),
        ("Termination", "Termination"),
        ("Retirement", "Retirement"),
        ("Contract end", "Contract end"),
        ("Mutual separation", "Mutual separation"),
    ]
    FNF_CHOICES = [("Pending", "Pending"), ("Processing", "Processing"), ("Paid", "Paid")]
    REHIRE_CHOICES = [("Yes", "Yes"), ("Maybe", "Maybe"), ("No", "No")]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="offboarding_cases")
    # Existing User-oda link (irundha). Illana snapshot fields use aagum.
    employee = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="offboarding_cases")

    # Employee snapshot (user delete aanaalum history irukkum)
    emp_id = models.CharField(max_length=30)
    name = models.CharField(max_length=150)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=25, blank=True)
    designation = models.CharField(max_length=150, blank=True)
    department = models.CharField(max_length=150, blank=True)
    manager = models.CharField(max_length=150, blank=True)
    joined_on = models.DateField(null=True, blank=True)

    # Exit details
    exit_type = models.CharField(max_length=20, choices=EXIT_TYPE_CHOICES, default="Resignation")
    reason = models.CharField(max_length=255, blank=True)
    resigned_on = models.DateField(null=True, blank=True)  # resignation / termination date
    last_working_day = models.DateField()
    relieved_on = models.DateField(null=True, blank=True)

    # Full & final
    fnf_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    fnf_status = models.CharField(max_length=15, choices=FNF_CHOICES, default="Pending")

    # Letters
    relieving_letter_issued = models.BooleanField(default=False)
    experience_letter_issued = models.BooleanField(default=False)

    # Exit interview
    rating = models.PositiveSmallIntegerField(default=0)  # 0 = not rated, 1-5
    rehire = models.CharField(max_length=10, choices=REHIRE_CHOICES, default="Yes")
    feedback = models.TextField(blank=True)

    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="offboarding_cases_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["last_working_day"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "emp_id"],
            condition=Q(is_delete=False, relieved_on__isnull=True),
            name="uniq_open_offboarding_per_employee",
        )]
        indexes = [
            models.Index(fields=["organization", "last_working_day"]),
            models.Index(fields=["organization", "relieved_on"]),
        ]

    # ---- frontend statusOf() / dueInfo() ----
    @property
    def clearance_done(self):
        return self.clearances.filter(is_done=True).count()

    @property
    def clearance_total(self):
        return self.clearances.count()

    @property
    def status(self):
        if self.relieved_on:
            return "Relieved"
        return "Clearance" if self.clearance_done > 0 else "Notice Period"

    @property
    def days_left(self):
        return (self.last_working_day - timezone.localdate()).days

    @property
    def pending_owners(self):
        return sorted(set(self.clearances.filter(is_done=False).values_list("item__owner", flat=True)))

    def clean(self):
        errors = {}
        if not (self.name or "").strip():
            errors["name"] = "Employee name is required."
        if self.last_working_day and self.resigned_on and self.last_working_day < self.resigned_on:
            errors["last_working_day"] = "Last working day cannot be before the resignation date."
        if self.joined_on and self.resigned_on and self.resigned_on < self.joined_on:
            errors["resigned_on"] = "Resignation date cannot be before the joining date."
        if not 0 <= (self.rating or 0) <= 5:
            errors["rating"] = "Rating must be between 0 and 5."
        if self.fnf_amount is not None and self.fnf_amount < 0:
            errors["fnf_amount"] = "Amount cannot be negative."
        if self.employee_id and self.employee.organization_id != self.organization_id:
            errors["employee"] = "Employee belongs to a different organization."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        is_new = self._state.adding
        self.full_clean()
        super().save(*args, **kwargs)
        if is_new:
            # Every active checklist item-ku oru clearance row create pannum
            items = OffboardingChecklistItem.objects.filter(organization_id=self.organization_id, is_active=True)
            OffboardingClearance.objects.bulk_create(
                [OffboardingClearance(case=self, item=i) for i in items]
            )

    def mark_relieved(self, on=None):
        self.relieved_on = on or timezone.localdate()
        self.save(update_fields=["relieved_on", "updated_at"])

    def reopen(self):
        self.relieved_on = None
        self.save(update_fields=["relieved_on", "updated_at"])

    def __str__(self):
        return f"{self.emp_id} - {self.name} ({self.exit_type})"


class OffboardingClearance(models.Model):
    case = models.ForeignKey(OffboardingCase, on_delete=models.CASCADE, related_name="clearances")
    item = models.ForeignKey(OffboardingChecklistItem, on_delete=models.PROTECT, related_name="clearances")
    is_done = models.BooleanField(default=False)
    done_at = models.DateTimeField(null=True, blank=True)
    done_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="offboarding_clearances_done")

    class Meta:
        ordering = ["item__order", "item_id"]
        constraints = [models.UniqueConstraint(fields=["case", "item"], name="uniq_clearance_per_case_item")]

    def save(self, *args, **kwargs):
        if self.is_done and not self.done_at:
            self.done_at = timezone.now()
        elif not self.is_done:
            self.done_at = None
            self.done_by = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.case.name} - {self.item.label}"


# =====================================================================
# MISSING MODELS (Timesheet leave, Leave limit, Payslip, Performance, UI settings)
# =====================================================================
class PerformanceSettings(models.Model):
    """Per-organization defaults for performance review workflows."""
    organization = models.OneToOneField(Organization, on_delete=models.CASCADE, related_name="performance_settings")
    default_cycle_type = models.CharField(max_length=20, choices=PerformanceReviewCycle.CYCLE_TYPES, default="QUARTERLY")
    allow_self_review = models.BooleanField(default=True)
    require_manager_review = models.BooleanField(default=True)
    require_employee_acknowledgement = models.BooleanField(default=False)
    rating_scale_min = models.PositiveSmallIntegerField(default=1)
    rating_scale_max = models.PositiveSmallIntegerField(default=5)
    reminder_days_before_deadline = models.PositiveSmallIntegerField(default=7)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        if self.rating_scale_max <= self.rating_scale_min:
            raise ValidationError({"rating_scale_max": "Maximum rating must exceed minimum rating."})

    def __str__(self):
        return f"Performance settings - {self.organization}"

class LeaveType(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, null=True, blank=True, related_name="leave_types")
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=30)
    annual_quota = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    is_paid = models.BooleanField(default=True)
    requires_approval = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=["organization", "code"], condition=models.Q(is_active=True),
            name="uniq_active_leave_type_org_code")]

    def __str__(self):
        return self.name


class LeaveRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"

    employee = models.ForeignKey(User, on_delete=models.CASCADE, related_name="leave_requests")
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="leave_requests")
    leave_type = models.ForeignKey(LeaveType, on_delete=models.PROTECT, related_name="requests")
    start_date = models.DateField()
    end_date = models.DateField()
    total_days = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    approver = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="leave_approvals")
    manager_comment = models.TextField(blank=True)
    applied_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    is_delete = models.BooleanField(default=False)

    def clean(self):
        errors = {}
        if self.end_date and self.start_date and self.end_date < self.start_date:
            errors["end_date"] = "End date cannot be before start date."
        if self.leave_type_id and self.leave_type.organization_id not in (None, self.organization_id):
            errors["leave_type"] = "Leave type belongs to a different organization."
        if self.approver_id:
            if self.approver_id == self.employee_id:
                errors["approver"] = "Employee cannot approve their own leave."
            elif self.approver.organization_id not in (None, self.organization_id):
                errors["approver"] = "Approver belongs to a different organization."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.organization_id = self.employee.organization_id
        self.status = (self.status or "PENDING").upper()
        if self.start_date and self.end_date and self.end_date >= self.start_date:
            self.total_days = Decimal((self.end_date - self.start_date).days + 1)
        if self.status != self.Status.PENDING and not self.reviewed_at:
            self.reviewed_at = timezone.now()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee} - {self.start_date} to {self.end_date}"


class PermissionPolicy(models.Model):
    organization = models.OneToOneField(Organization, on_delete=models.CASCADE, related_name="permission_policy")
    monthly_limit_hours = models.DecimalField(max_digits=5, decimal_places=2, default=12)


class PaySlipRemark(models.Model):
    payslip = models.ForeignKey(PaySlip, on_delete=models.CASCADE, related_name="remark_list")
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="payslip_remarks")
    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)


class PayslipTypeAssignment(models.Model):
    """Team-ku default type, employee-ku override."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="payslip_type_assignments")
    template = models.ForeignKey(PayslipTemplate, on_delete=models.CASCADE, related_name="assignments")
    team = models.OneToOneField(Team, on_delete=models.CASCADE, null=True, blank=True, related_name="payslip_type")
    employee = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True, related_name="payslip_type")

    def clean(self):
        if bool(self.team_id) == bool(self.employee_id):
            raise ValidationError("Select either a team or an employee.")
        target = self.team or self.employee
        if target.organization_id != self.organization_id or self.template.organization_id != self.organization_id:
            raise ValidationError("Organization mismatch.")

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class PerformanceTeamSetting(models.Model):
    team = models.OneToOneField(Team, on_delete=models.CASCADE, related_name="performance_setting")
    color = models.CharField(max_length=20, blank=True)
    is_enabled = models.BooleanField(default=True)
    metrics = models.JSONField(default=list, blank=True)  # [["Task Completion", 90]]


class OrganizationUIConfig(models.Model):
    """Renamed field labels, rating scale, review types, report/KPI settings, timesheet tasks."""
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="ui_configs")
    key = models.CharField(max_length=60)  # "user_labels", "rating_scale", "review_types"
    value = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["organization", "key"], name="uniq_org_ui_config")]
        
import uuid
from django.core.exceptions import ValidationError
from django.db import models



class Course(models.Model):
    STATUS = [("Draft", "Draft"), ("In review", "In review"), ("Approved", "Approved"), ("Published", "Published")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="courses")
    client_id = models.CharField(max_length=40)  # frontend course.id
    title = models.CharField(max_length=255)
    meta = models.JSONField(default=dict, blank=True)     # desc, category, lang, owner, min, pass, certificate...
    content = models.JSONField(default=dict, blank=True)  # editor draft: {v, slides, brand}
    status = models.CharField(max_length=20, choices=STATUS, default="Draft")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="courses_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["organization", "client_id"], name="uniq_course_client_id")]


class CourseAsset(models.Model):
    """Editor-la upload panna video / recorded audio."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="assets")
    slide_id = models.CharField(max_length=60)
    kind = models.CharField(max_length=5, choices=[("video", "Video"), ("audio", "Audio")])
    file = models.FileField(upload_to="course_assets/%Y/%m/")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["course", "slide_id", "kind"], name="uniq_course_asset")]


class CoursePackage(models.Model):
    """One Publish = one version. Old versions are never overwritten."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="packages")
    version = models.PositiveIntegerField()
    folder = models.CharField(max_length=255)  # extracted files (used for Launch)
    zip_file = models.CharField(max_length=255)  # download / backup
    published_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="packages_published")
    published_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-version"]
        constraints = [models.UniqueConstraint(fields=["course", "version"], name="uniq_course_version")]


class Question(models.Model):
    """Question Bank page."""
    TYPES = [(t, t) for t in ["Multiple Choice", "Multiple Answer", "True / False", "Short Answer",
                              "Rearrange", "Matching Pairs", "Drag & Drop"]]

    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="bank_questions")
    type = models.CharField(max_length=20, choices=TYPES)
    question = models.TextField()
    category = models.CharField(max_length=100, blank=True)
    marks = models.DecimalField(max_digits=6, decimal_places=2, default=1)
    options = models.JSONField(default=list, blank=True)
    correct = models.JSONField(default=list, blank=True)       # [0, 2]
    option_marks = models.JSONField(default=list, blank=True)  # Multiple Answer
    pairs = models.JSONField(default=list, blank=True)         # [["left", "right"]]
    answer = models.TextField(blank=True)                      # Short Answer
    description = models.TextField(blank=True)
    explanation = models.TextField(blank=True)
    branching = models.JSONField(default=dict, blank=True)     # {correct, incorrect}
    mandatory = models.BooleanField(default=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="bank_questions_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)


class CourseTemplate(models.Model):
    """Templates page: user create panra custom templates."""
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="course_templates")
    name = models.CharField(max_length=150)
    description = models.CharField(max_length=300, blank=True)
    layout_type = models.CharField(max_length=30)
    base_category = models.CharField(max_length=100, blank=True)
    theme = models.JSONField(default=dict, blank=True)      # {c1, c2, fg, style, deco, angle, bg}
    overrides = models.JSONField(default=dict, blank=True)  # {title, body / q / passMsg}
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="course_templates_created")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)


class IssuedCertificate(models.Model):
    """Learner-ku certificate issue aana record."""
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="certificates")
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="certificates")
    certificate_id = models.CharField(max_length=60, unique=True)
    recipient_name = models.CharField(max_length=200)
    score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    design = models.JSONField(default=dict, blank=True)  # issue panna time-la irundha design
    issued_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["course", "user"], name="uniq_certificate_per_course_user")]

    def clean(self):
        if self.course_id and self.user_id and self.course.organization_id != self.user.organization_id:
            raise ValidationError("User belongs to a different organization.")

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)
        


class PermissionDefinition(models.Model):
    module_key = models.CharField(max_length=100, db_index=True)
    module_label = models.CharField(max_length=150)
    permission_key = models.CharField(max_length=200, unique=True)
    label = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    class Meta:
        db_table = "iam_permission_definitions"
        ordering = ["module_key", "permission_key"]

class RolePermission(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="iam_role_permissions")
    role = models.ForeignKey(Role, on_delete=models.CASCADE, related_name="iam_permissions")
    permission = models.ForeignKey(PermissionDefinition, on_delete=models.CASCADE, related_name="role_assignments")
    is_granted = models.BooleanField(default=True)
    class Meta:
        db_table = "iam_role_permissions"
        constraints = [models.UniqueConstraint(fields=["organization","role","permission"], name="uniq_iam_org_role_permission")]

class UserPermissionOverride(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="iam_user_permissions")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="iam_permission_overrides")
    permission = models.ForeignKey(PermissionDefinition, on_delete=models.CASCADE, related_name="user_overrides")
    is_granted = models.BooleanField(default=True)
    class Meta:
        db_table = "iam_user_permission_overrides"
        constraints = [models.UniqueConstraint(fields=["organization","user","permission"], name="uniq_iam_org_user_permission")]
    def clean(self):
        if self.user_id and self.organization_id and self.user.organization_id != self.organization_id:
            raise ValidationError("User does not belong to this organization.")
    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class AccessLog(models.Model):
    """History: yaaroda access-ai, yaar, eppo, enna-lerndhu enna-va maathinaanga."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="access_logs")
    changed_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="access_changes"
    )
    old_permissions = models.JSONField(default=list, blank=True)
    new_permissions = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user} - {self.created_at:%d-%m-%Y %H:%M}"
class QuizAttempt(models.Model):
    """One finished run of a published course. Marks are calculated on the server."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="attempts")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="quiz_attempts")
    answers = models.JSONField(default=dict, blank=True)
    correct_count = models.PositiveIntegerField(default=0)
    question_count = models.PositiveIntegerField(default=0)
    earned = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    score = models.DecimalField(max_digits=5, decimal_places=2, default=0)  # percentage
    pass_mark = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    passed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        
#=====================================================================
# ROLES & RESPONSIBILITIES (User Assignments -> Roles tab)
# =====================================================================
class CustomRole(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="custom_roles")
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True)
    parent_key = models.CharField(max_length=40, default="system-org")  # "system-org" or CustomRole id
    responsibilities = models.JSONField(default=list, blank=True)
    permissions = models.JSONField(default=dict, blank=True)  # display only; access = Permissions page
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "name"], condition=Q(is_delete=False), name="uniq_live_custom_role")]


class SupportAssignment(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="support_assignments")
    role_key = models.CharField(max_length=40)  # "system-manager" or CustomRole id
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="support_assignments")
    responsibility = models.CharField(max_length=150)
    assigned_at = models.DateField(default=timezone.localdate)
    is_delete = models.BooleanField(default=False)

    class Meta:
        ordering = ["id"]
        constraints = [models.UniqueConstraint(
            fields=["organization", "role_key", "user"], condition=Q(is_delete=False),
            name="uniq_live_support_assignment")]