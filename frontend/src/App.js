import React, { useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useState } from "react";
import Navbar from "./components/Navbar";
import LandingPage from "./components/landingpage";
import AboutUs from "./components/AboutUs";
import Faq from "./components/Faq";
import OurApproachPage from "./components/OurApproachPage";
import AuthPage from "./components/AuthPage";
import ResetPasswordPage from "./components/ResetPasswordPage";
import ResetPasswordConfirmPage from "./components/ResetPasswordConfirmPage";
import ProfilePage from "./components/ProfilePage";
import ChangePasswordPage from "./components/ChangePasswordPage";
import DashboardPage from "./components/DashboardPage";

import Nutrition from "./components/Nutrition";
import Fitness from "./components/Fitness";
import Learning from "./components/Learning";
import MentalHealth from "./components/MentalHealth";
import AiCoaching from "./components/AICoachingPage";
import Careers from "./components/Careers";
import Features from "./components/features";
import ProtectedRoute from "./components/ProtectedRoute";
import Footer from "./components/Footer";
import ScrollToTop from "./components/ScrollToTop";

import PrivacyPolicy from "./components/PrivacyPolicy";
import TermsOfService from "./components/TermsOfService";
import TrustandSafety from "./components/TrustandSafety";
import Partnerships from "./components/Partnerships";
import BookaDemo from "./components/BookaDemo";
import Enquire from "./components/Enquire";
import Blog from "./components/Blog";
import Contact from "./components/Contact";
import HelpCenter from "./components/HelpCenter";
import FeedbackWidget from "./components/feedback/FeedbackWidget";

import ResumeBuilder from "./components/Resumebuilderrouter";
import Homepage from "./components/HomePage";
import MyResumes from "./components/MyResumes";
import Templates from "./components/Templates";
import ComingSoon from "./components/ComingSoon";
import Skill from "./components/skill";
import { APP_ENV, API_BASE_URL } from "./config";
import SkilDashboard from "./components/skilldashboard";
import SkillHome from "./components/Skillhome";
import FeedbackList from "./components/FeedbackList";
import AdminRolesPage from "./components/user1";
import TrainerRolesPage from "./components/Trainer";
import UserPage from "./components/user";
import JobCode from "./components/jobcode";
import Organizations from "./components/Organizations";
import RolesStart from "./components/RolesStart";
import UserAssignments from "./components/UserAssignments";
import Permissions from "./components/Permissions";
import AdminDashboardContent from "./components/AdminDashboardContent";
import Timesheet from "./components/Timesheet";
import AdminLayout from "./components/Adminlayout";
import Document, { EmployeeComplianceDocuments } from "./components/Document";
import Payslip from "./components/Payslip";
import Employeetimesheet from "./components/Employeetimesheet";
import Leavepermission from "./components/Leavepermission";
import Performance from "./components/Performance";
import GoalsReview from "./components/GoalsReview";
import Jobportal from "./components/Jobportal";
import Offboarding from "./components/Offboarding";
import Onboarding from "./components/onboarding";
import Hrreport from "./components/Hrreport";
import Userscreation from "./components/Usercreation";
import Course from "./components/studio/course";
import HomePageStudio from "./components/studio/HomePageStudio";
import TemplatesPage from "./components/studio/TemplatesPage";
import QuestionBank from "./components/studio/QuestionBank";
import { CertificateEditor } from "./components/studio/Certificate";
import { PermissionsProvider, useHasPermission } from "./components/permissionSystem";
import CoursesPage from "./components/CoursesPage";
import LaunchTest from "./components/studio/LaunchTest";
function PermissionRoute({ permission, children }) {
  const allowed = useHasPermission(permission);
  return allowed ? children : <Navigate to="/admin-dashboard" replace />;
}

function TimesheetPermissionRoute({ children }) {
  const location = useLocation();
  const permission = new URLSearchParams(location.search).get("tab") === "timesheet" ? "timesheets.view" : "scheduler.view";
  return <PermissionRoute permission={permission}>{children}</PermissionRoute>;
}

const AppLayout = () => {
  const location = useLocation();
   const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const hideFooterRoutes = [
    "/get-started",
    "/reset-password",
    "/reset-password-confirm",
    "/features/coming-soon",
    "/builder",
    "/my-resumes",
    "/skill",
    "/skill-gap-analyzer",
    "/skilldashboard",
    "/user",
    "/admin/roles",
    "/trainer/roles",
    "/feedback",
    "/organizations",
    "/permissions",
    "/roles-assistants",
    "/user-assignments",
    "/timesheet",
    "/document",
    "/my-documents",
     "/job",
    "/payslip",
    "/employeetimesheet",
    "/leave-permission",
    "/performance",
    "/goals",
    "/jobportal",
    "/offboarding",
    "/onboarding",
    "/hrreport",
    "/users",
    "/homestudio",
    "/courses",
    "/templatesstudio",
    "/questions",
    "/certificate",
    "/CoursesPage",
  ];

  const hideNavbarRoutes = [
    "/my-resumes",
    "/builder",
    "/home",
    "/templates",
    "/job",
    "/organizations",
    "/permissions",
    "/roles-assistants",
    "/user-assignments",
    "/admin-dashboard",
    "/timesheet",
    "/document",
    "/my-documents",
    "/payslip",
    "/employeetimesheet",
    "/leave-permission",
    "/performance",
    "/goals",
    "/jobportal",
    "/offboarding",
    "/onboarding",
    "/hrreport",
    "/users",
    "/homestudio",
    "/courses",
    "/templatesstudio",
    "/questions",
    "/certificate",
    "/CoursesPage",
  ];

  const hideFooter = hideFooterRoutes.includes(location.pathname);
  const hideNavbar = hideNavbarRoutes.includes(location.pathname);
  const hideFeedbackWidget = [
    "/feedback",
    "/user",
    "/admin/roles",
    "/trainer/roles",
  ].includes(location.pathname);

  return (
    <>
      {!hideNavbar && <Navbar />}
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route path="/about" element={<AboutUs />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/our-approach" element={<OurApproachPage />} />
        <Route path="/get-started" element={<AuthPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/book-demo" element={<BookaDemo />} />
        <Route path="/trust-safety" element={<TrustandSafety />} />
        <Route path="/partnerships" element={<Partnerships />} />
        <Route path="/enquire" element={<Enquire />} />
        <Route path="/Blog" element={<Blog />} />
        <Route path="/Contact" element={<Contact />} />
        <Route path="/help-center" element={<HelpCenter />} />
        <Route path="/terms-of-service" element={<TermsOfService />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/features/coming-soon" element={<ComingSoon />} />
        <Route
          path="/reset-password-confirm"
          element={<ResetPasswordConfirmPage />}
        />

        {/* ✅ Trainer and Admin Routes */}
        <Route path="/admin/roles" element={<AdminRolesPage />} />
        <Route path="/trainer/roles" element={<TrainerRolesPage />} />
        <Route path="/trainer/dashboard" element={<Navigate to="/" replace />} />
        <Route path="/admin/dashboard" element={<Navigate to="/" replace />} />

        <Route path="/skillhome" element={<SkillHome />} />
        <Route path="/user" element={<UserPage />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/change-password"
          element={
            <ProtectedRoute>
              <ChangePasswordPage />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/services/nutrition" element={<Nutrition />} />
        <Route path="/services/fitness" element={<Fitness />} />
        <Route path="/services/learning" element={<Learning />} />
        <Route path="/services/mental-health" element={<MentalHealth />} />
        <Route path="/ai-coaching" element={<AiCoaching />} />
        <Route path="/careers" element={<Careers />} />
        <Route path="/features" element={<Features />} />
        <Route path="/feedback" element={<FeedbackList />} />
        <Route
          path="/builder"
          element={
            <ProtectedRoute featureName="Resume Builder">
              <ResumeBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="/home"
          element={
            <ProtectedRoute featureName="Resume Builder">
              <Homepage />
            </ProtectedRoute>
          }
        />
        <Route path="/my-resumes" element={<MyResumes />} />
        <Route
          path="/templates"
          element={
            <ProtectedRoute featureName="resume templates">
              <Templates />
            </ProtectedRoute>
          }
        />
        <Route
          path="/skill-gap-analyzer"
          element={
            <ProtectedRoute featureName="Skill Gap Analyzer">
              <Skill />
            </ProtectedRoute>
          }
        />
        <Route
          path="/skill"
          element={<Navigate to="/skill-gap-analyzer" replace />}
        />
        <Route path="/skilldashboard" element={<SkilDashboard />} />
        <Route path="/job" element={<PermissionRoute permission="job_codes.view"><JobCode /></PermissionRoute>} />
        <Route path="/organizations" element={<PermissionRoute permission="organizations.view"><Organizations /></PermissionRoute>} />
        <Route path="/roles-assistants" element={<PermissionRoute permission="roles.view"><AdminLayout><RolesStart /></AdminLayout></PermissionRoute>} />
        <Route path="/user-assignments" element={<PermissionRoute permission="user_assignments.view"><UserAssignments /></PermissionRoute>} />
        <Route path="/permissions" element={<PermissionRoute permission="permissions.view"><AdminLayout><Permissions /></AdminLayout></PermissionRoute>} />
        <Route path="/admin-dashboard" element={<AdminDashboardContent />} />
          <Route
          path="/timesheet"
          element={
            <TimesheetPermissionRoute><AdminLayout><Timesheet /></AdminLayout></TimesheetPermissionRoute>
          }
        />
<Route
          path="/document"
          element={
            <PermissionRoute permission="compliance_documents.view">
            <AdminLayout>
              <Document />
            </AdminLayout>
            </PermissionRoute>
          }
        />
        <Route
          path="/my-documents"
          element={
            <AdminLayout>
              <EmployeeComplianceDocuments />
            </AdminLayout>
          }
        />
        <Route
          path="/employeetimesheet"
          element={
            <AdminLayout>
              <Employeetimesheet />
            </AdminLayout>
          }
        />
           <Route
          path="/leave-permission"
          element={
            <PermissionRoute permission="leave.view">
            <AdminLayout>
              <Leavepermission />
            </AdminLayout>
            </PermissionRoute>
          }
        />
<Route path="/performance" element={<PermissionRoute permission="performance.view"><AdminLayout><Performance /></AdminLayout></PermissionRoute>} />
    <Route path="/payslip" element={<PermissionRoute permission="payslips.view"><AdminLayout><Payslip /></AdminLayout></PermissionRoute>} />
    <Route path="/jobportal" element={<PermissionRoute permission="job_portal.view"><AdminLayout><Jobportal /></AdminLayout></PermissionRoute>} />
    <Route path="/goals" element={<PermissionRoute permission="goals.view"><AdminLayout><GoalsReview /></AdminLayout></PermissionRoute>} />
    <Route path="/onboarding" element={<PermissionRoute permission="onboarding.view"><AdminLayout><Onboarding /></AdminLayout></PermissionRoute>} />
    <Route path="/offboarding" element={<PermissionRoute permission="offboarding.view"><AdminLayout><Offboarding /></AdminLayout></PermissionRoute>} />
    <Route path="/hrreport" element={<PermissionRoute permission="hr_reports.view"><AdminLayout><Hrreport /></AdminLayout></PermissionRoute>} />
    <Route path="/users" element={<PermissionRoute permission="users.view"><AdminLayout><Userscreation /></AdminLayout></PermissionRoute>} />
    
<Route path="/launch" element={<LaunchTest />} />
          {/* Home Page */}
          <Route
            path="/homestudio"
            element={<AdminLayout><HomePageStudio /></AdminLayout>}
          />

          {/* Courses Page */}
          <Route
            path="/courses"
            element={<AdminLayout><Course /></AdminLayout>}
          />

          {/* Other Pages */}
          <Route
            path="/templatesstudio"
            element={<AdminLayout><TemplatesPage onEditorOpenChange={setTemplateEditorOpen} /></AdminLayout>}
          />

         <Route path="/questions" element={<AdminLayout><QuestionBank /></AdminLayout>} />
         <Route path="/CoursesPage" element={<AdminLayout><CoursesPage /></AdminLayout>} />
         

           <Route
  path="/certificate"
  element={
    <AdminLayout>
      <CertificateEditor
        course={{ id: "sample", title: "Sample Course" }}
        onBack={() => window.history.back()}
        onSave={(cert) => console.log("Certificate saved:", cert)}
      />
    </AdminLayout>
  }
/>
      

          {/* Default Route */}
          <Route
            path="*"
            element={<Navigate to="/courses" replace />}
          />
      </Routes>

      {!hideFooter && <Footer />}
      {!hideFeedbackWidget && <FeedbackWidget />}
    </>
  );
};

function App() {
  useEffect(() => {
    document.title = "Lernevo - Transform Your Life The Smarter Way";
  }, []);

  return (
    <Router>
      <PermissionsProvider><AppLayout /></PermissionsProvider>
    </Router>
  );
}

export default App;
