import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { usePermissionSystem, getRolesForOrganization } from "./permissionSystem";
import {
  ChevronDown,
  LayoutGrid,
  Users,
  Building2,
  Briefcase,
  UserCog,
  Wallet,
  FileText,
  BookOpen,
  Library,
  GraduationCap,
  Dumbbell,
  ClipboardList,
  Utensils,
  Salad,
  Brain,
  HeartPulse,
  Tag,
  Link2,
  Settings,
  User,
  CalendarDays,
  CalendarClock,
  CalendarCheck,
  UserRoundCheck,
  BriefcaseBusiness,
  UserRoundPlus,
  UserRoundMinus,
  ChartNoAxesCombined,
  Home,
  LayoutTemplate,
  ListChecks,
  Image as ImageIcon,
  Sparkles,
  Palette,
  LifeBuoy,
  FilePlus,
  Award,
} from "lucide-react";

// Maps sidebar item labels to actual app routes.
// Add an entry here whenever a real page exists for that item.
export const ROUTE_MAP = {
  Dashboard: "/admin-dashboard",
  Users: "/users",
  "User Assignments": "/user-assignments",
  Organizations: "/organizations",
  "Job Codes": "/job",
  "Permissions": "/permissions",
  // Timesheet section: Scheduler is the first page. /timesheet with no ?tab= also opens the Scheduler.
  Scheduler: "/timesheet?tab=scheduler",
  Timesheets: "/timesheet?tab=timesheet",
  "My Timesheet": "/employeetimesheet",
  Payslips: "/payslip",
  "Compliance Documents": "/document",
  "Performance Review": "/performance",
  "Goals Review": "/goals",
  "Job Portal": "/jobportal",
  "Onboarding": "/onboarding",
  "Offboarding": "/offboarding",
  Profile: "/profile",
  "Leave and Permissions": "/leave-permission",
  "HR Reports": "/hrreport",
  "Settings": "/settings",
  // Content Studio section (change these paths to match your router)
  "overview": "/homestudio",
  "Courses": "/courses",
  "Content Creation": "/courses",   // Content Studio > Content Creation opens the course.js page
  Templates: "/templatesstudio",
  "Question Bank": "/questions",
  
  "Content Studio": "/studio",

  "Help & Docs": "/help",
  // Certificate section (change this path to match your router)
  "Certificate Creation": "/certificate",
};

export const NAV_SECTIONS = [
  {
    label: "Overview",
    items: [{ icon: LayoutGrid, label: "Dashboard" }],
  },
  {
    label: "Organization & People ",
    items: [
      { icon: Building2, label: "Organizations" },
      { icon: Users, label: "Users" },
      { icon: UserCog, label: "User Assignments" },
      { icon: Briefcase, label: "Job Codes" },
      { icon: UserCog, label: "Permissions" },
    ],
  },
  {
    label: "HR Operations",
    items: [
      { icon: CalendarClock, label: "Scheduler" },
      { icon: CalendarDays, label: "Timesheets" },
      { icon: CalendarCheck, label: "Leave and Permissions" },
      { icon: Wallet, label: "Payslips" },
      { icon: FileText, label: "Compliance Documents" },
      { icon: Brain, label: "Performance Review" },
      { icon: UserRoundCheck, label: "Goals Review" },
      { icon: BriefcaseBusiness, label: "Job Portal" },
      { icon: UserRoundPlus, label: "Onboarding" },
      { icon: UserRoundMinus, label: "Offboarding" },
      { icon: ChartNoAxesCombined, label: "HR Reports" },
      { icon: Settings, label: "Settings" },
    ],
  },
  {
    label: "Content Studio",
    items: [
      { icon: Home, label: "overview" },
      { icon: FilePlus, label: "Content Creation" },
      { icon: LayoutTemplate, label: "Templates" },
      { icon: ListChecks, label: "Question Bank" },
      
      { icon: Sparkles, label: "Content Studio" },
      { icon: LifeBuoy, label: "Help & Docs" },
    ],
  },
  {
    label: "Certificate",
    items: [{ icon: Award, label: "Certificate Creation" }],
  },
  {
    label: "Learning",
    items: [
      // same page as Content Studio > Courses, but the ?from=learning makes the URL unique,
      // so the sidebar knows which "Courses" to highlight
      { icon: FilePlus, label: "Courses", path: "/courses?from=learning" },
      { icon: Library, label: "Library" },
      { icon: GraduationCap, label: "Curriculum" },
    ],
  },
  {
    label: "Fitness",
    items: [
      { icon: Dumbbell, label: "Workouts" },
      { icon: ClipboardList, label: "Workout Plans" },
    ],
  },
  {
    label: "Nutrition",
    items: [
      { icon: Utensils, label: "Meals" },
      { icon: Salad, label: "Meal Plans" },
    ],
  },
  {
    label: "Mental Health",
    items: [
      { icon: Brain, label: "Mental Health Items" },
      { icon: HeartPulse, label: "Mental Health Plans" },
    ],
  },
  {
    label: "Personalization",
    items: [
      { icon: Tag, label: "Keywords" },
      { icon: Link2, label: "Entity Keywords" },
    ],
  },
  {
    label: "System",
    items: [
      { icon: Settings, label: "Settings" },
      { icon: User, label: "Profile" },
    ],
  },
];

// unique id for a menu item (the same label can appear in more than one section)
const itemId = (section, item) => `${section.label}::${item.label}`;
// an item can carry its own path; otherwise it uses ROUTE_MAP
const itemPath = (item) => item.path || ROUTE_MAP[item.label];

export default function Sidebar({ onModuleSelect, activeOrganization = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { organization, hasPermission } = usePermissionSystem();
  const organizationLogo = activeOrganization?.logo || activeOrganization?.logoUrl || activeOrganization?.logo_url || "";
  const [organizationLogoFailed, setOrganizationLogoFailed] = useState(false);

  const [active, setActive] = useState("Overview::Dashboard");
  // role is remembered so the Timesheet / Scheduler page can follow it (Employee sees only own plans)
  const [role, setRole] = useState(() => {
    try { return localStorage.getItem("lv-role") || "Super Admin"; } catch (err) { return "Super Admin"; }
  });
  const [roleOpen, setRoleOpen] = useState(false);

  // Track which sections are expanded (dropdown open)
  // Every page renders its own <Sidebar/>, so it remounts on each click. The open/closed state is
  // remembered in sessionStorage so a dropdown never snaps shut when you move to another page.
  const [openSections, setOpenSections] = useState(() => {
    const all = Object.fromEntries(NAV_SECTIONS.map((s) => [s.label, true]));
    try { return { ...all, ...JSON.parse(sessionStorage.getItem("lv-open-sections") || "{}") }; } catch (err) { return all; }
  });
  useEffect(() => {
    try { sessionStorage.setItem("lv-open-sections", JSON.stringify(openSections)); } catch (err) { /* ignore */ }
  }, [openSections]);

  useEffect(() => {
    setOrganizationLogoFailed(false);
  }, [activeOrganization?.id, activeOrganization?.name, organizationLogo]);

  const roles = ["Super Admin", "Org Admin", "Manager", "Employee", ...getRolesForOrganization(organization).map((item) => item.name)];
  const sidebarPermission = (section, label) => {
    if (section.label.trim() === "Organization & People") {
      const keys = { Organizations: "organizations.view", Users: "users.view", "User Assignments": "user_assignments.view", "Job Codes": "job_codes.view", Permissions: "permissions.view" };
      return keys[label] ? hasPermission(keys[label]) : true;
    }
    if (section.label === "HR Operations") {
      const keys = { Scheduler: "scheduler.view", Timesheets: "timesheets.view", "Leave and Permissions": "leave.view", Payslips: "payslips.view", "Compliance Documents": "compliance_documents.view", "Performance Review": "performance.view", "Goals Review": "goals.view", "Job Portal": "job_portal.view", Onboarding: "onboarding.view", Offboarding: "offboarding.view", "HR Reports": "hr_reports.view", Settings: "settings.view" };
      return keys[label] ? hasPermission(keys[label]) : true;
    }
    return true;
  };

  // Keep the highlighted item in sync with the current URL.
  // When we're inside an organization workspace, the parent controls the active
  // module via `activeOrganization`, so we skip URL matching (the URL stays
  // "/organizations" while the workspace renders different modules).
  useEffect(() => {
    if (activeOrganization) return;
    // "/timesheet" without a ?tab= opens the Scheduler, so highlight Scheduler
    const current =
      location.pathname === "/timesheet" && !location.search
        ? "/timesheet?tab=scheduler"
        : location.pathname + location.search;
    // look through the real menu items (ROUTE_MAP also has alias keys like "Users")
    // every entry keeps its section, so two items with the same label (Courses) stay separate
    const entries = NAV_SECTIONS.flatMap((s) => s.items.map((it) => ({ section: s, item: it })));
    const matched =
      entries.find((e) => itemPath(e.item) === current) ||
      entries.find((e) => itemPath(e.item) === location.pathname);
    if (matched) {
      setActive(itemId(matched.section, matched.item));
      // Auto-open the section that contains the active item
      setOpenSections((prev) => ({ ...prev, [matched.section.label]: true }));
    }
  }, [location.pathname, location.search, activeOrganization]);

  const handleItemClick = (section, item) => {
    setActive(itemId(section, item));
    if (onModuleSelect?.(item.label, itemPath(item)) === true) return;
    const path = itemPath(item);
    if (path) {
      navigate(path);
    }
  };

  const changeRole = (r) => {
    setRole(r);
    setRoleOpen(false);
    try { localStorage.setItem("lv-role", r); } catch (err) { /* ignore */ }
    window.dispatchEvent(new Event("lv-role")); // tells the Timesheet / Scheduler page
    // an employee has no team Timesheets page, so send them to the Scheduler
    if (r === "Employee" && location.pathname === "/timesheet" && location.search.includes("tab=timesheet")) {
      navigate("/timesheet?tab=scheduler");
    }
  };

  const toggleSection = (label) => {
    setOpenSections((prev) => ({
      ...prev,
      [label]: !prev[label],
    }));
  };

  return (
    <div className="lv-sidebar-slot">
    <div className="lv-sidebar">
      <style>{`
        .lv-sidebar {
          --bg: #ffffff;
          --bg-soft: #f4f8ff;
          --border: rgba(31, 76, 176, 0.1);
          --text: #14213d;
          --text-dim: #5b6b8c;
          --text-faint: #8fa0bf;
          --blue-1: #2f6bff;
          --blue-2: #5b8dff;
          --blue-glow: rgba(47, 107, 255, 0.25);

          width: 272px;
          height: 100vh;
          position: fixed;       /* always stays on screen while the page scrolls */
          top: 0;
          left: 0;
          z-index: 100;
          background: linear-gradient(180deg, var(--bg) 0%, var(--bg-soft) 100%);
          color: var(--text);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
          display: flex;
          flex-direction: column;
          border-right: 1px solid var(--border);
          box-sizing: border-box;
        }

        .lv-sidebar-slot { width: 272px; min-width: 272px; height: 100vh; flex-shrink: 0; }

        .lv-sidebar * { box-sizing: border-box; }

        .lv-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 22px 20px 18px 20px;
        }

        .lv-brand-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .lv-brand-icon svg { color: white; width: 20px; height: 20px; }

        .lv-brand-logo {
          height: 34px;
          width: auto;
          object-fit: contain;
        }

        .lv-brand-text-title {
          font-size: 15px;
          font-weight: 700;
          letter-spacing: -0.01em;
          line-height: 1.1;
        }

        .lv-brand-text-sub {
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 0.08em;
          color: var(--blue-2);
          margin-top: 2px;
        }

        .lv-role-block {
          padding: 0 20px 18px 20px;
        }

        .lv-role-label {
          font-size: 10.5px;
          font-weight: 600;
          letter-spacing: 0.07em;
          color: var(--text-faint);
          margin-bottom: 8px;
        }

        .lv-role-select {
          position: relative;
          width: 100%;
        }

        .lv-role-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 12px;
          border-radius: 10px;
          background: #eef3ff;
          border: 1px solid var(--border);
          color: var(--text);
          font-size: 13.5px;
          font-weight: 600;
          cursor: pointer;
        }

        .lv-role-btn:hover { background: #e2ebff; }

        .lv-role-btn svg {
          width: 15px; height: 15px; color: var(--text-dim);
          transition: transform 0.15s ease;
        }

        .lv-role-btn[data-open="true"] svg { transform: rotate(180deg); }

        .lv-role-menu {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          background: #ffffff;
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 6px;
          z-index: 10;
          box-shadow: 0 12px 28px rgba(20, 33, 61, 0.14);
        }

        .lv-role-option {
          padding: 8px 10px;
          border-radius: 7px;
          font-size: 13px;
          color: var(--text-dim);
          cursor: pointer;
        }

        .lv-role-option:hover { background: #f0f4ff; color: var(--text); }
        .lv-role-option[data-selected="true"] { color: var(--blue-1); background: rgba(47,107,255,0.1); font-weight: 600; }

        .lv-nav {
          flex: 1;
          min-height: 0;   /* lets the menu scroll inside the sidebar */
          overflow-y: auto;
          padding: 4px 14px 20px 14px;
        }

        .lv-nav::-webkit-scrollbar { width: 6px; }
        .lv-nav::-webkit-scrollbar-thumb { background: rgba(47,107,255,0.15); border-radius: 3px; }

        .lv-section { margin-top: 8px; }
        .lv-section:first-child { margin-top: 4px; }

        /* Clickable section header (acts as dropdown toggle) */
        .lv-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 8px;
          cursor: pointer;
          user-select: none;
          transition: background 0.12s ease;
        }

        .lv-section-header:hover {
          background: #eef3ff;
        }

        .lv-section-label {
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: var(--text-faint);
        }

        .lv-section-header:hover .lv-section-label {
          color: var(--blue-1);
        }

        .lv-section-chevron {
          width: 14px;
          height: 14px;
          color: var(--text-faint);
          transition: transform 0.2s ease;
          flex-shrink: 0;
        }

        .lv-section-header[data-open="true"] .lv-section-chevron {
          transform: rotate(180deg);
        }

        .lv-section-header[data-open="true"] .lv-section-label {
          color: var(--blue-1);
        }

        /* Smooth expand/collapse of items */
        .lv-section-items {
          overflow: hidden;
          transition: max-height 0.25s ease, opacity 0.2s ease;
        }

        .lv-section-items[data-open="false"] {
          max-height: 0;
          opacity: 0;
        }

        .lv-section-items[data-open="true"] {
          max-height: 700px;
          opacity: 1;
          margin-top: 4px;
        }

        .lv-item {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 9px 12px;
          border-radius: 10px;
          margin-bottom: 2px;
          cursor: pointer;
          font-size: 13.8px;
          font-weight: 500;
          color: var(--text-dim);
          position: relative;
          transition: background 0.12s ease, color 0.12s ease;
        }

        .lv-item svg {
          width: 17px;
          height: 17px;
          flex-shrink: 0;
        }

        .lv-item:hover {
          background: #eef3ff;
          color: var(--text);
        }

        .lv-item[data-active="true"] {
          background: linear-gradient(135deg, var(--blue-1), #4d7dff);
          color: #ffffff;
          box-shadow: 0 6px 18px var(--blue-glow);
        }

        .lv-item[data-active="true"]::before {
          content: "";
          position: absolute;
          left: -14px;
          top: 50%;
          transform: translateY(-50%);
          width: 3px;
          height: 18px;
          background: var(--blue-2);
          border-radius: 2px;
        }
      `}</style>

      <div className="lv-brand">
        {activeOrganization ? <>
          <div className="lv-brand-icon" style={{ width: 34, height: 34, borderRadius: 9, overflow: "hidden", background: organizationLogo && !organizationLogoFailed ? "transparent" : "linear-gradient(135deg, var(--blue-1), var(--blue-2))" }}>
            {organizationLogo && !organizationLogoFailed
              ? <img src={organizationLogo} alt={`${activeOrganization.name} logo`} className="lv-brand-logo" style={{ width: 34, height: 34 }} onError={() => setOrganizationLogoFailed(true)} />
              : <Building2 aria-hidden="true" />}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="lv-brand-text-title" title={activeOrganization.name} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{activeOrganization.name}</div>
          </div>
        </> : <>
          <div className="lv-brand-icon">
            <img src="/logo.png" alt="Lernevo logo" className="lv-brand-logo" />
          </div>
          <div>
            <div className="lv-brand-text-title">Lernevo</div>
            <div className="lv-brand-text-sub">INTEGRATED PLATFORM</div>
          </div>
        </>}
      </div>

      <div className="lv-role-block">
        <div className="lv-role-label">SIGNED IN AS</div>
        <div className="lv-role-select">
          <button
            className="lv-role-btn"
            data-open={roleOpen}
            onClick={() => setRoleOpen((v) => !v)}
          >
            {role}
            <ChevronDown />
          </button>
          {roleOpen && (
            <div className="lv-role-menu">
              {roles.map((r) => (
                <div
                  key={r}
                  className="lv-role-option"
                  data-selected={r === role}
                  onClick={() => changeRole(r)}
                >
                  {r}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <nav className="lv-nav">
        {NAV_SECTIONS.map((section) => {
          const isOpen = !!openSections[section.label];
          return (
            <div className="lv-section" key={section.label}>
              {/* Section header - click to toggle dropdown */}
              <div
                className="lv-section-header"
                data-open={isOpen}
                onClick={() => toggleSection(section.label)}
              >
                <span className="lv-section-label">
                  {section.label.toUpperCase()}
                </span>
                <ChevronDown className="lv-section-chevron" />
              </div>

              {/* Sub-items (dropdown content) */}
              <div className="lv-section-items" data-open={isOpen}>
                {section.items
                  .filter((item) => !(role === "Employee" && item.label === "Timesheets"))
                  .filter((item) => sidebarPermission(section, item.label))
                  .map((item) => {
                    const Icon = item.icon;
                    const isActive = active === itemId(section, item);
                    return (
                      <div
                        className="lv-item"
                        data-active={isActive}
                        key={item.label}
                        onClick={() => handleItemClick(section, item)}
                      >
                        <Icon />
                        {item.label}
                      </div>
                    );
                  })}
              </div>
            </div>
          );
        })}
      </nav>
    </div>
    </div>
  );
}