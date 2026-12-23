/**
 * accessCatalog.js
 * ---------------------------------------------------------------------------
 * Single source of truth for the access types available in each module.
 *  - Permissions.js        -> renders them as groups in the Add Access popup
 *  - permissionSystem.js   -> builds permission keys such as `timesheets.approve` from the same list
 *
 * item.key      == permission suffix (module "timesheets" + key "approve" => "timesheets.approve")
 * item.wired    == true  -> already checked via hasPermission() in Timesheet.js / Scheduler.js
 * item.wired    == false -> defined here, but the page still needs a hasPermission() check (TODO)
 * item.requires -> access that must also be granted (auto-selected in the UI)
 * item.risk     -> "low" | "medium" | "high"  ("high" shows a Sensitive badge)
 */

const it = (key, label, desc, risk = "low", extra = {}) => ({ key, label, desc, risk, wired: false, ...extra });

export const ACCESS_CATALOG = {
  /* =========================== TIMESHEET =========================== */
  Timesheet: {
    permissionModule: "timesheets",
    groups: [
      {
        id: "viewing", label: "Viewing", tone: "view", 
        items: [
          it("view", "View timesheets", "Week, month & calendar views", "low", { wired: true }),
          it("details", "Open day details", "Click a day to see clock in/out, break & notes", "low", { requires: ["view"] }),
          it("view.overtime", "View overtime & break data", "Overtime hours and break totals", "low", { requires: ["view"] }),
          it("view.leave", "View leave & holiday markers", "Leave, holiday and off-day tags on the grid", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "entry", label: "Entry & Editing", tone: "edit", 
        items: [
          it("create", "Fill missing timesheets", "Add an entry for a day marked Missing", "medium", { wired: true, requires: ["view"] }),
          it("update", "Edit entries", "Change clock in/out, break, shift & work-done notes", "medium", { wired: true, requires: ["view", "details"] }),
          it("reset", "Reset to calculated hours", "Discard manual edits and go back to system hours", "medium", { requires: ["update"] }),
          it("fields.manage", "Add / remove custom fields", "Create extra fields on a day's timesheet", "medium", { requires: ["update"] }),
        ],
      },
      {
        id: "approval", label: "Approvals", tone: "approve", 
        items: [
          it("approve", "Approve a day", "Approve one employee-day", "medium", { wired: true, requires: ["view", "details"] }),
          it("approve.bulk", "Approve all pending days", "“Approve all” for an employee or whole team", "high", { wired: true, requires: ["approve"] }),
          it("reject", "Reject / send back", "Return a day to the employee with a reason", "medium", { requires: ["approve"] }),
        ],
      },
      {
        id: "data", label: "Reports & Data", tone: "data", 
        items: [
          it("export", "Export timesheets", "Download as Excel / CSV", "medium", { requires: ["view"] }),
          it("print", "Print timesheets", "Print or save as PDF", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "sensitive", label: "Sensitive Actions", tone: "delete", 
        items: [
          it("delete", "Delete entries", "Permanently remove a timesheet entry", "high", { requires: ["view", "update"] }),
          it("reopen", "Reopen approved days", "Undo an approval so it can be edited again", "high", { requires: ["approve"] }),
          it("lock", "Lock & unlock periods", "Freeze a pay period so nobody can edit it", "high", { requires: ["view"] }),
        ],
      },
    ],
    presets: {
      Viewer: ["view", "details", "view.overtime", "view.leave"],
      Editor: ["view", "details", "view.overtime", "view.leave", "create", "update", "reset", "fields.manage"],
      Approver: ["view", "details", "view.overtime", "view.leave", "approve", "approve.bulk", "reject"],
      Manager: ["view", "details", "view.overtime", "view.leave", "create", "update", "reset", "fields.manage", "approve", "approve.bulk", "reject", "export", "print"],
      "Full Access": "ALL",
    },
    // maps old view / edit / delete rules to the new keys
    legacy: {
      view: ["view", "details", "view.overtime", "view.leave"],
      edit: ["create", "update", "reset", "fields.manage"],
      delete: ["delete"],
    },
  },

  /* =========================== SCHEDULER =========================== */
  Scheduler: {
    permissionModule: "scheduler",
    groups: [
      {
        id: "viewing", label: "Viewing", tone: "view", 
        items: [
          it("view", "View schedules", "Board and month views", "low", { wired: true }),
          it("view.all_teams", "View all teams", "See teams other than your own", "low", { requires: ["view"] }),
          it("view.notes", "View plan notes", "Read the notes attached to a plan", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "plans", label: "Plans", tone: "edit", 
        items: [
          it("schedule.create", "Give plans", "Create a plan for an employee", "medium", { wired: true, requires: ["view"] }),
          it("schedule.update", "Edit plans", "Change date, time, type and notes", "medium", { wired: true, requires: ["view"] }),
          it("schedule.assign_team", "Give a plan to a whole team", "One plan for every member", "high", { requires: ["schedule.create"] }),
          it("schedule.reassign", "Reassign plans", "Move a plan to another employee", "medium", { requires: ["schedule.update"] }),
          it("schedule.notify", "Notify employees", "Send a notification when a plan is given", "low", { requires: ["schedule.create"] }),
        ],
      },
      {
        id: "teams", label: "Teams", tone: "team", 
        items: [
          it("teams.create", "Create teams", "Add a new team", "medium", { wired: true, requires: ["view"] }),
          it("teams.update", "Update teams", "Rename a team or change its lead", "medium", { wired: true, requires: ["view"] }),
          it("teams.members", "Add / remove team members", "Manage who is in the team", "medium", { requires: ["teams.update"] }),
        ],
      },
      {
        id: "managers", label: "Managers", tone: "team", 
        items: [
          it("managers.create", "Create managers", "Add a new manager", "medium", { wired: true, requires: ["view"] }),
          it("managers.update", "Update managers", "Edit a manager's details", "medium", { wired: true, requires: ["view"] }),
          it("managers.assign", "Assign managers to teams", "Choose which teams a manager handles", "medium", { requires: ["managers.update"] }),
        ],
      },
      {
        id: "data", label: "Reports & Tracking", tone: "data", 
        items: [
          it("export", "Export schedules", "Download schedules as Excel / CSV", "medium", { wired: true, requires: ["view"] }),
          it("acknowledgements.view", "See acknowledgements", "Who has tapped “Got it” on a plan", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "sensitive", label: "Sensitive Actions", tone: "delete", 
        items: [
          it("schedule.delete", "Delete plans", "Remove a plan permanently", "high", { wired: true, requires: ["view", "schedule.update"] }),
          it("teams.delete", "Delete teams", "Remove a team", "high", { wired: true, requires: ["teams.update"] }),
          it("managers.delete", "Delete managers", "Remove a manager", "high", { wired: true, requires: ["managers.update"] }),
        ],
      },
    ],
    presets: {
      Viewer: ["view", "view.all_teams", "view.notes"],
      Planner: ["view", "view.all_teams", "view.notes", "schedule.create", "schedule.update", "schedule.assign_team", "schedule.notify"],
      "Team Admin": ["view", "view.all_teams", "view.notes", "teams.create", "teams.update", "teams.members", "managers.create", "managers.update", "managers.assign"],
      Manager: ["view", "view.all_teams", "view.notes", "schedule.create", "schedule.update", "schedule.assign_team", "schedule.reassign", "schedule.notify", "teams.create", "teams.update", "teams.members", "export", "acknowledgements.view"],
      "Full Access": "ALL",
    },
    legacy: {
      view: ["view", "view.all_teams", "view.notes"],
      edit: ["schedule.create", "schedule.update", "schedule.reassign", "schedule.notify"],
      delete: ["schedule.delete"],
    },
  },

  /* ============================ PAYSLIP ============================ */
  Payslip: {
    permissionModule: "payslips",
    groups: [
      {
        id: "viewing", label: "Viewing", tone: "view",
        items: [
          it("view", "View payslips", "Team list with pay period and status"),
          it("details", "Open employee pay details", "Earnings, deductions and pay calculation", "low", { requires: ["view"] }),
          it("view.net", "View net pay & salary amounts", "See the money values in the list and payslip", "medium", { requires: ["view"] }),
          it("history", "View remarks & history", "Past remarks and changes on a payslip", "low", { requires: ["details"] }),
          it("preview", "Preview payslip", "Open the payslip preview", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "generate", label: "Generate & Send", tone: "approve",
        items: [
          it("generate", "Generate payslips", "Generate a payslip for one employee", "medium", { requires: ["view", "details"] }),
          it("generate.bulk", "Generate for many employees", "Select a team or several employees at once", "high", { requires: ["generate"] }),
          it("email", "Email payslips", "Send payslips to employees by email", "medium", { requires: ["view", "preview"] }),
          it("approve", "Approve payslips", "Approve a generated payslip", "medium", { requires: ["view", "details"] }),
          it("download", "Download payslips", "Download the payslip as PDF", "medium", { requires: ["view", "preview"] }),
        ],
      },
      {
        id: "editing", label: "Editing", tone: "edit",
        items: [
          it("update", "Edit earnings & deductions", "Add, change or remove pay components", "high", { requires: ["view", "details"] }),
          it("remarks", "Add remarks", "Write a remark on an employee's payslip", "low", { requires: ["details"] }),
          it("type.change", "Change payslip type", "Fixed, Hourly, Daily, Commission, etc.", "medium", { requires: ["view"] }),
        ],
      },
      {
        id: "teams", label: "Payroll Teams", tone: "team",
        items: [
          it("teams.create", "Create payroll teams", "Group employees for payslip runs", "medium", { requires: ["view"] }),
          it("teams.update", "Update payroll teams", "Rename a team or change its departments", "medium", { requires: ["view"] }),
          it("employees.assign", "Add / remove team employees", "Move employees between teams", "medium", { requires: ["teams.update"] }),
        ],
      },
      {
        id: "data", label: "Reports & Data", tone: "data",
        items: [
          it("export", "Export payslips", "Export as PDF or Excel", "medium", { requires: ["view"] }),
          it("print", "Print payslips", "Print a payslip", "low", { requires: ["preview"] }),
        ],
      },
      {
        id: "sensitive", label: "Sensitive Actions", tone: "delete",
        items: [
          it("delete", "Delete payslips", "Permanently remove a payslip", "high", { requires: ["view", "details"] }),
          it("teams.delete", "Delete payroll teams", "Remove a team and its assignments", "high", { requires: ["teams.update"] }),
        ],
      },
    ],
    presets: {
      Viewer: ["view", "details", "view.net", "history", "preview"],
      Editor: ["view", "details", "view.net", "history", "preview", "update", "remarks", "type.change"],
      "Payroll Operator": ["view", "details", "view.net", "history", "preview", "generate", "generate.bulk", "email", "download", "update", "remarks", "type.change", "export"],
      Approver: ["view", "details", "view.net", "history", "preview", "approve"],
      "Full Access": "ALL",
    },
    legacy: {
      view: ["view", "details", "view.net", "history", "preview"],
      edit: ["update", "remarks", "type.change"],
      delete: ["delete"],
    },
  },

  /* ===================== LEAVE & PERMISSIONS ====================== */
  "Leave & Permissions": {
    permissionModule: "leave",
    groups: [
      {
        id: "requests", label: "Permission Requests", tone: "view",
        items: [
          it("view", "View permission requests", "My Requests tab and request details"),
          it("view.team", "View team requests", "Approval, Approved and Rejected tabs", "low", { requires: ["view"] }),
          it("create", "Apply for permission", "Submit a new permission request", "low", { requires: ["view"] }),
          it("update", "Edit requests", "Change a request that is still pending", "medium", { requires: ["view"] }),
          it("cancel", "Cancel requests", "Withdraw a pending request", "low", { requires: ["view"] }),
        ],
      },
      {
        id: "approval", label: "Approvals", tone: "approve",
        items: [
          it("approve", "Approve requests", "Approve a pending request", "medium", { requires: ["view", "view.team"] }),
          it("reject", "Reject requests", "Reject a request with a reason", "medium", { requires: ["view", "view.team"] }),
          it("remarks", "Add approver comments", "Leave a comment on a decision", "low", { requires: ["approve"] }),
          it("limit", "Change monthly limit", "Set permission hours per employee", "high", { requires: ["view"] }),
        ],
      },
      {
        id: "holidays", label: "Holidays", tone: "team",
        items: [
          it("holidays.view", "View holiday calendar", "Month view and holiday sets"),
          it("holiday_sets.create", "Create holiday sets", "Make a set for a country or location", "medium", { requires: ["holidays.view"] }),
          it("holiday_sets.update", "Edit holiday sets", "Add or change holidays in a set", "medium", { requires: ["holidays.view"] }),
          it("holiday_sets.assign", "Assign holidays to employees", "Choose who follows which holiday set", "high", { requires: ["holiday_sets.update"] }),
        ],
      },
      {
        id: "data", label: "Reports & Data", tone: "data",
        items: [
          it("export", "Export leave records", "Download requests as Excel / CSV", "medium", { requires: ["view"] }),
        ],
      },
      {
        id: "sensitive", label: "Sensitive Actions", tone: "delete",
        items: [
          it("delete", "Delete requests", "Permanently remove a request", "high", { requires: ["view"] }),
          it("holiday_sets.delete", "Delete holiday sets", "Remove a set and its assignments", "high", { requires: ["holiday_sets.update"] }),
        ],
      },
    ],
    presets: {
      Employee: ["view", "create", "update", "cancel", "holidays.view"],
      Viewer: ["view", "view.team", "holidays.view"],
      Approver: ["view", "view.team", "approve", "reject", "remarks", "holidays.view"],
      "HR Admin": ["view", "view.team", "create", "update", "cancel", "approve", "reject", "remarks", "holidays.view", "holiday_sets.create", "holiday_sets.update", "holiday_sets.assign", "export"],
      "Full Access": "ALL",
    },
    legacy: {
      view: ["view", "view.team", "holidays.view"],
      edit: ["create", "update", "cancel", "holiday_sets.create", "holiday_sets.update"],
      delete: ["delete"],
    },
  },

  /* =========================== ONBOARDING =========================== */
  Onboarding: {
    permissionModule: "onboarding",
    groups: [
      {
        id: "viewing", label: "Viewing", tone: "view",
        items: [
          it("view", "View onboarding dashboard", "New hires list, progress and activities"),
          it("profile.view", "Open new-hire profile", "Overview, employment and joining details", "low", { requires: ["view"] }),
          it("personal.view", "View personal details", "Contact and personal information", "medium", { requires: ["profile.view"] }),
          it("schedule.view", "View joining schedule", "Start dates and first-day activities", "low", { requires: ["view"] }),
          it("audit.view", "View admin & audit history", "Who changed what during onboarding", "medium", { requires: ["profile.view"] }),
        ],
      },
      {
        id: "hires", label: "New Hires", tone: "edit",
        items: [
          it("create", "Add new hires", "Create an onboarding record", "medium", { requires: ["view"] }),
          it("update", "Edit hire details", "Personal and employment details", "medium", { requires: ["profile.view"] }),
          it("audit.notes", "Add audit notes", "Write notes in the audit history", "low", { requires: ["audit.view"] }),
        ],
      },
      {
        id: "documents", label: "Documents", tone: "approve",
        items: [
          it("documents.view", "View & preview documents", "Open submitted files", "medium", { requires: ["view"] }),
          it("documents.verify", "Verify documents", "Mark a document verified or rejected", "medium", { requires: ["documents.view"] }),
          it("documents.manage", "Add / update / remove documents", "Manage a hire's document list", "medium", { requires: ["documents.view"] }),
          it("documents.types", "Manage document types", "Create or edit required document types", "high", { requires: ["documents.view"] }),
        ],
      },
      {
        id: "tasks", label: "Tasks & Setup", tone: "team",
        items: [
          it("tasks.manage", "Manage pre-boarding tasks", "Checklist items for each hire", "medium", { requires: ["view"] }),
          it("setup.manage", "Update setup checklist", "Accounts, equipment and access", "medium", { requires: ["view"] }),
          it("joining_plan.manage", "Edit joining plan", "First-day details and scheduled activities", "medium", { requires: ["profile.view"] }),
        ],
      },
      {
        id: "comms", label: "Orientation & Messages", tone: "data",
        items: [
          it("orientation.manage", "Assign orientation sessions", "In-person or online sessions", "medium", { requires: ["view"] }),
          it("messages.send", "Send messages & reminders", "Reminders for pending documents and tasks", "medium", { requires: ["view"] }),
        ],
      },
      {
        id: "sensitive", label: "Sensitive Actions", tone: "delete",
        items: [
          it("delete", "Remove new hires", "Delete an onboarding record", "high", { requires: ["profile.view"] }),
        ],
      },
    ],
    presets: {
      Viewer: ["view", "profile.view", "schedule.view"],
      Coordinator: ["view", "profile.view", "schedule.view", "documents.view", "tasks.manage", "setup.manage", "orientation.manage", "messages.send"],
      Verifier: ["view", "profile.view", "documents.view", "documents.verify"],
      "HR Admin": ["view", "profile.view", "personal.view", "schedule.view", "audit.view", "create", "update", "audit.notes", "documents.view", "documents.verify", "documents.manage", "tasks.manage", "setup.manage", "joining_plan.manage", "orientation.manage", "messages.send"],
      "Full Access": "ALL",
    },
    legacy: {
      view: ["view", "profile.view", "schedule.view"],
      edit: ["create", "update", "tasks.manage", "setup.manage", "joining_plan.manage"],
      delete: ["delete"],
    },
  },

  "Job Portal": {
    permissionModule: "job_portal",
    groups: [
      {
        id: "job_portal", label: "Job Portal", tone: "edit",
        items: [
          it("view", "View job portal", "Vacancy list", "low"),
          it("create", "Create job postings", "Add a new vacancy", "medium", { requires: ["view"] }),
          it("update", "Update job postings", "Edit vacancy details and options", "medium", { requires: ["view"] }),
          it("delete", "Delete job postings", "Remove a vacancy", "high", { requires: ["view"] }),
          it("publish", "Publish job postings", "Open or close a vacancy", "medium", { requires: ["view"] }),
          it("applicants.update", "Update applicant status", "Add, edit and remove applicants", "medium", { requires: ["view"] }),
          it("export", "Export applicants", "Download as CSV", "medium", { requires: ["view"] }),
        ],
      },
    ],
    presets: { Viewer: ["view"], "Full Access": "ALL" },
    legacy: { view: ["view"], edit: ["create", "update", "publish", "applicants.update", "export"], delete: ["delete"] },
  },

  Offboarding: {
    permissionModule: "offboarding",
    groups: [
      {
        id: "offboarding", label: "Offboarding", tone: "edit",
        items: [
          it("view", "View offboarding", "Exit records and progress", "low"),
          it("create", "Create offboarding records", "Start an exit", "medium", { requires: ["view"] }),
          it("update", "Update offboarding records", "Details, checklist and letters", "medium", { requires: ["view"] }),
          it("delete", "Delete offboarding records", "Remove a record", "high", { requires: ["view"] }),
          it("relieve", "Mark employees as relieved", "Close an exit", "high", { requires: ["view"] }),
          it("reopen", "Reopen offboarding", "Undo relieving", "high", { requires: ["view"] }),
          it("settlement.update", "Update final settlements", "Amount and status", "high", { requires: ["view"] }),
        ],
      },
    ],
    presets: { Viewer: ["view"], "Full Access": "ALL" },
    legacy: { view: ["view"], edit: ["create", "update", "relieve", "reopen", "settlement.update"], delete: ["delete"] },
  },

  /* ======================= ORGANIZATION & PEOPLE ======================= */
  // Keys here are FULL permission keys (they already exist in permissionSystem.js), colours come from the action.
  "Organization & People": {
    permissionModule: null,
    fullKeys: true,
    toneBy: "action",
    groups: [
      {
        id: "organizations", label: "Organizations", short: "Organizations", icon: "Building2", tone: "view",
        items: [
          it("organizations.view", "View organizations", "Organization list and details"),
          it("organizations.employees.view", "View employee directory", "See the people inside an organization", "low", { requires: ["organizations.view"] }),
          it("organizations.create", "Create organizations", "Add a new organization", "medium", { requires: ["organizations.view"] }),
          it("organizations.update", "Update organization details", "Name, address and settings", "medium", { requires: ["organizations.view"] }),
          it("organizations.employees.create", "Add organization employees", "Add people to an organization", "medium", { requires: ["organizations.employees.view"] }),
          it("organizations.records.manage", "Manage workspace records", "Records inside the organization workspace", "medium", { requires: ["organizations.view"] }),
          it("organizations.status.change", "Change organization status", "Activate or deactivate an organization", "high", { requires: ["organizations.update"] }),
          it("organizations.delete", "Delete organizations", "Permanently remove an organization", "high", { requires: ["organizations.update"] }),
        ],
      },
      {
        id: "users", label: "Users", short: "Users", icon: "Users", tone: "view",
        items: [
          it("users.view", "View users", "User list and profiles"),
          it("users.create", "Create users", "Invite or add a user", "medium", { requires: ["users.view"] }),
          it("users.update", "Update users", "Edit user details", "medium", { requires: ["users.view"] }),
          it("users.status.change", "Change user status", "Activate, deactivate or suspend a user", "high", { requires: ["users.update"] }),
          it("users.delete", "Delete users", "Permanently remove a user", "high", { requires: ["users.update"] }),
        ],
      },
      {
        id: "user_assignments", label: "User Assignments", short: "Assignments", icon: "UserCog", tone: "view",
        items: [
          it("user_assignments.view", "View user assignments", "Who is assigned to what"),
          it("user_assignments.create", "Create assignments", "Assign a user to a role or team", "medium", { requires: ["user_assignments.view"] }),
          it("user_assignments.update", "Update assignments", "Change an existing assignment", "medium", { requires: ["user_assignments.view"] }),
          it("user_assignments.import", "Import assignments", "Bulk upload from a file", "high", { requires: ["user_assignments.create"] }),
          it("user_assignments.export", "Export assignments", "Download assignments as a file", "medium", { requires: ["user_assignments.view"] }),
          it("user_assignments.delete", "Delete assignments", "Remove an assignment", "high", { requires: ["user_assignments.update"] }),
        ],
      },
      {
        id: "job_codes", label: "Job Codes", short: "Job Codes", icon: "Briefcase", tone: "view",
        items: [
          it("job_codes.view", "View job codes", "Job code list"),
          it("job_codes.create", "Create job codes", "Add a new job code", "medium", { requires: ["job_codes.view"] }),
          it("job_codes.update", "Update job codes", "Edit a job code", "medium", { requires: ["job_codes.view"] }),
          it("job_codes.status.change", "Change job code status", "Activate or deactivate a job code", "medium", { requires: ["job_codes.update"] }),
          it("job_codes.delete", "Delete job codes", "Remove a job code", "high", { requires: ["job_codes.update"] }),
        ],
      },
      {
        id: "roles", label: "Roles & Responsibilities", short: "Roles", icon: "ShieldCheck", tone: "view",
        items: [
          it("roles.view", "View roles", "Roles and what they cover"),
          it("roles.create", "Create custom roles", "Define a new role", "medium", { requires: ["roles.view"] }),
          it("roles.update", "Update custom roles", "Edit a custom role", "medium", { requires: ["roles.view"] }),
          it("roles.assignments.manage", "Manage support assignments", "Assistants and support roles", "medium", { requires: ["roles.view"] }),
          it("roles.delete", "Delete custom roles", "Remove a custom role", "high", { requires: ["roles.update"] }),
        ],
      },
      {
        id: "permissions", label: "Permissions", short: "Permissions", icon: "KeyRound", tone: "view",
        items: [
          it("permissions.view", "View permission settings", "See who can do what"),
          it("permissions.configure", "Configure role permissions", "Change what a role is allowed to do", "high", { requires: ["permissions.view"] }),
          it("permissions.reset", "Reset role permissions", "Restore a role's default permissions", "high", { requires: ["permissions.view"] }),
        ],
      },
    ],
    presets: {
      Viewer: ["organizations.view", "organizations.employees.view", "users.view", "user_assignments.view", "job_codes.view", "roles.view", "permissions.view"],
      "Staff Editor": ["organizations.view", "organizations.employees.view", "users.view", "users.create", "users.update", "users.status.change", "user_assignments.view", "user_assignments.create", "user_assignments.update", "user_assignments.import", "user_assignments.export", "job_codes.view", "roles.view", "permissions.view"],
      "Organization Editor": ["organizations.view", "organizations.employees.view", "organizations.create", "organizations.update", "organizations.employees.create", "organizations.records.manage", "organizations.status.change", "users.view", "user_assignments.view", "job_codes.view", "job_codes.create", "job_codes.update", "job_codes.status.change", "roles.view", "permissions.view"],
      "Roles Editor": ["organizations.view", "users.view", "user_assignments.view", "job_codes.view", "roles.view", "roles.create", "roles.update", "roles.assignments.manage", "permissions.view", "permissions.configure", "permissions.reset"],
      "Full Access": "ALL",
    },
    legacy: {
      view: ["organizations.view", "organizations.employees.view", "users.view", "user_assignments.view", "job_codes.view", "roles.view", "permissions.view"],
      edit: ["organizations.create", "organizations.update", "users.create", "users.update", "user_assignments.create", "user_assignments.update", "job_codes.create", "job_codes.update", "roles.create", "roles.update"],
      delete: ["organizations.delete", "users.delete", "user_assignments.delete", "job_codes.delete", "roles.delete"],
    },
  },
};

// Hidden until the page can actually control them
const HIDDEN = {
  Timesheet: ["reject", "export", "print", "delete", "reopen", "lock"],
  Scheduler: ["view.all_teams", "schedule.reassign", "schedule.notify", "export", "acknowledgements.view", "managers.create", "managers.update", "managers.assign", "managers.delete"],
  "Organization & People": ["permissions.view", "permissions.configure", "permissions.reset"],
};
Object.entries(HIDDEN).forEach(([moduleKey, hidden]) => {
  const c = ACCESS_CATALOG[moduleKey];
  const keep = (keys) => (keys === "ALL" ? keys : keys.filter((k) => !hidden.includes(k)));
  c.groups = c.groups.map((g) => ({ ...g, items: g.items.filter((i) => !hidden.includes(i.key)) })).filter((g) => g.items.length);
  [c.presets, c.legacy].forEach((map) => Object.keys(map).forEach((name) => { map[name] = keep(map[name]); }));
});

/* Modules without a catalog yet keep the original three access types */
export const GENERIC_ACCESS = [
  { key: "view", label: "View", desc: "Can view the data", tone: "view" },
  { key: "edit", label: "Edit", desc: "Can modify the data", tone: "edit" },
  { key: "delete", label: "Delete", desc: "Can delete the data", tone: "delete" },
];
export const GENERIC_PRESETS = { Viewer: ["view"], Editor: ["view", "edit"], Manager: ["view", "edit", "delete"] };

/* ------------------------------ helpers ------------------------------ */
export const getCatalog = (moduleKey) => ACCESS_CATALOG[moduleKey] || null;
export const catalogItems = (moduleKey) => getCatalog(moduleKey)?.groups.flatMap((group) => group.items.map((item) => ({ ...item, group }))) || [];
export const allAccessKeys = (moduleKey) => getCatalog(moduleKey) ? catalogItems(moduleKey).map((item) => item.key) : GENERIC_ACCESS.map((item) => item.key);
export const findAccessItem = (moduleKey, key) => catalogItems(moduleKey).find((item) => item.key === key) || null;

export function accessLabel(moduleKey, key) {
  if (getCatalog(moduleKey)) return findAccessItem(moduleKey, key)?.label || key;
  return GENERIC_ACCESS.find((item) => item.key === key)?.label || key;
}

// chip colour: view | edit | delete | approve | data | team
export function actionTone(key) {
  if (/(^|\.)delete$/.test(key)) return "delete";
  if (/(^|\.)view$/.test(key)) return "view";
  if (/(status\.change|configure|reset)$/.test(key)) return "approve";
  if (/(import|export)$/.test(key)) return "data";
  return "edit";
}
export function accessTone(moduleKey, key) {
  if (getCatalog(moduleKey)?.toneBy === "action") return actionTone(key);
  if (getCatalog(moduleKey)) {
    if (/(^|\.)delete$/.test(key)) return "delete";
    return findAccessItem(moduleKey, key)?.group.tone || "view";
  }
  return GENERIC_ACCESS.find((item) => item.key === key)?.tone || "view";
}

export function presetMap(moduleKey) {
  const catalog = getCatalog(moduleKey);
  if (!catalog) return GENERIC_PRESETS;
  return Object.fromEntries(Object.entries(catalog.presets).map(([name, keys]) => [name, keys === "ALL" ? allAccessKeys(moduleKey) : keys]));
}
export const presetNames = (moduleKey) => Object.keys(presetMap(moduleKey));

export function presetForAccess(moduleKey, keys) {
  const found = Object.entries(presetMap(moduleKey)).find(([, presetKeys]) => presetKeys.length === keys.length && presetKeys.every((key) => keys.includes(key)));
  return found ? found[0] : "Custom";
}

/** Turns an access on/off and handles its dependencies */
export function toggleAccess(moduleKey, selected, key, on) {
  const catalog = getCatalog(moduleKey);
  if (!catalog) {
    // original behaviour: no edit/delete without view
    let next = on ? [...new Set([...selected, key])] : selected.filter((item) => item !== key);
    if (on && key !== "view") next = [...new Set([...next, "view"])];
    if (!on && key === "view") next = [];
    return next;
  }
  const items = catalogItems(moduleKey);
  const requiresOf = (k) => items.find((item) => item.key === k)?.requires || [];
  const next = new Set(selected);
  if (on) {
    const add = (k) => { if (next.has(k)) return; next.add(k); requiresOf(k).forEach(add); };
    add(key);
  } else {
    const remove = (k) => { next.delete(k); items.filter((item) => item.requires?.includes(k) && next.has(item.key)).forEach((item) => remove(item.key)); };
    remove(key);
  }
  return items.map((item) => item.key).filter((k) => next.has(k)); // keep catalog order
}

/** Old rules (view/edit/delete) -> new keys */
export function migrateAccessTypes(moduleKey, types = []) {
  const catalog = getCatalog(moduleKey);
  if (!catalog || !types.some((type) => ["view", "edit", "delete"].includes(type)) || types.some((type) => !["view", "edit", "delete"].includes(type))) return types;
  const out = new Set();
  types.forEach((type) => (catalog.legacy[type] || []).forEach((key) => out.add(key)));
  if (out.size && !out.has("view") && findAccessItem(moduleKey, "view")) { out.add("view"); }
  return catalogItems(moduleKey).map((item) => item.key).filter((key) => out.has(key));
}

/** For permissionSystem.js: [[key, label], ...] */
export const catalogActions = (moduleKey) => catalogItems(moduleKey).map((item) => [item.key, item.label]);
/** default role permission keys, e.g. catalogPreset("Timesheet","Viewer") => ["timesheets.view", ...] */
export function catalogPreset(moduleKey, presetName) {
  const catalog = getCatalog(moduleKey);
  return (presetMap(moduleKey)[presetName] || []).map((key) => (catalog.fullKeys ? key : `${catalog.permissionModule}.${key}`));
}

export const hasSensitiveAccess = (moduleKey, keys = []) => keys.some((key) => findAccessItem(moduleKey, key)?.risk === "high");

/* ---------------- tone legend, per-area levels (used by the matrix + popup) ---------------- */
export const TONE_LABELS = { view: "View", edit: "Create / Edit", approve: "Status & Control", data: "Import / Export", team: "Team & Setup", delete: "Delete" };
export const TONE_LETTERS = { view: "V", edit: "E", approve: "C", data: "X", team: "T", delete: "D" };
export const TONE_ORDER = ["view", "edit", "approve", "data", "team", "delete"];
export const LEVELS = [["none", "None"], ["view", "View"], ["edit", "Edit"], ["full", "Full"]];

export const tonesInCatalog = (moduleKey) => TONE_ORDER.filter((tone) => catalogItems(moduleKey).some((item) => accessTone(moduleKey, item.key) === tone));

/** [{tone, count, total, labels[]}] for one group, given the selected keys */
export function groupToneSummary(moduleKey, group, selected) {
  return TONE_ORDER.map((tone) => {
    const all = group.items.filter((item) => accessTone(moduleKey, item.key) === tone);
    const on = all.filter((item) => selected.includes(item.key));
    return { tone, count: on.length, total: all.length, labels: on.map((item) => item.label) };
  }).filter((entry) => entry.total > 0);
}

export function groupLevelKeys(moduleKey, group, level) {
  if (level === "none") return [];
  if (level === "full") return group.items.map((item) => item.key);
  const allowed = level === "view" ? ["view"] : ["view", "edit"];
  return group.items.filter((item) => allowed.includes(accessTone(moduleKey, item.key))).map((item) => item.key);
}

export function currentGroupLevel(moduleKey, group, selected) {
  const on = group.items.map((item) => item.key).filter((key) => selected.includes(key));
  if (!on.length) return "none";
  for (const level of ["view", "edit", "full"]) {
    const keys = groupLevelKeys(moduleKey, group, level);
    if (keys.length === on.length && keys.every((key) => on.includes(key))) return level;
  }
  return "custom";
}