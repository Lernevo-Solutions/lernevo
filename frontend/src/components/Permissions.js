import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Briefcase, CalendarDays, Clock3, Wallet, FileText, Brain,
  Target, UserRoundPlus, UserRoundMinus, Pencil, Trash2, X, ShieldCheck,
  ChevronRight, Plus, Check, Info, Undo2,
} from "lucide-react";
import "./Permissions.css";
import { useAssignments, useUsers } from "./Orgstore";
import { usePermissionSystem } from "./permissionSystem";

// TEMP DEMO DATA, replace with organizations from the Organizations page / API
const PERMISSION_ORGANIZATIONS = [
  { id: "lernevo", name: "Lernevo Tech" }, { id: "greenleaf", name: "GreenLeaf Wellness" },
  { id: "northwind", name: "Northwind Logistics" }, { id: "acme", name: "Acme Retail" },
];
// TEMP DEMO DATA, replace with real users
const PERMISSION_USERS = [
  { id: "user-kumar", name: "Kumar", email: "kumar@lernevo.demo", employeeId: "EMP-1001", organizationId: "lernevo" },
  { id: "user-ravi", name: "Ravi", email: "ravi@northwind.demo", employeeId: "EMP-1002", organizationId: "northwind" },
  { id: "user-priya", name: "Priya", email: "priya@greenleaf.demo", employeeId: "EMP-1003", organizationId: "greenleaf" },
  { id: "user-surya", name: "Surya", email: "surya@acme.demo", employeeId: "EMP-1004", organizationId: "acme" },
  { id: "user-arun", name: "Arun", email: "arun@lernevo.demo", employeeId: "EMP-1005", organizationId: "lernevo" },
  { id: "user-navin", name: "Navin", email: "navin@northwind.demo", employeeId: "EMP-1006", organizationId: "northwind" },
  { id: "user-priya-acme", name: "Priya", email: "priya@acme.demo", employeeId: "EMP-1007", organizationId: "acme" },
  { id: "user-greenleaf-extra", name: "Maya", email: "maya@greenleaf.demo", employeeId: "EMP-1008", organizationId: "greenleaf" },
  { id: "user-northwind-extra", name: "Dev", email: "dev@northwind.demo", employeeId: "EMP-1009", organizationId: "northwind" },
  { id: "user-acme-extra", name: "Asha", email: "asha@acme.demo", employeeId: "EMP-1010", organizationId: "acme" },
];
const personById = (id) => PERMISSION_USERS.find((person) => person.id === id);
const organizationName = (person) => PERMISSION_ORGANIZATIONS.find((organization) => organization.id === person?.organizationId)?.name || "";
const personName = (id) => personById(id)?.name || "";
const personAvatarIndex = (id) => Math.max(0, PERMISSION_USERS.findIndex((person) => person.id === id)) % 5;
const GROUPS = ["HR Operations", "Managers", "Payroll Team"];
const ACCESS_TYPES = ["view", "edit", "delete"];
const ACCESS_TYPES_BY_MODULE = {
  "Organization & People": [
    { key: "create", label: "Create", helper: "Can create organizations and people records" },
    { key: "export", label: "Export", helper: "Can export organization and people data" },
  ],
  Timesheet: [
    { key: "create", label: "Create", helper: "Can create timesheets" },
    { key: "submit", label: "Submit", helper: "Can submit timesheets" },
    { key: "approve", label: "Approve", helper: "Can approve timesheets" },
    { key: "export", label: "Export", helper: "Can export timesheet data" },
  ],
  Payslip: [
    { key: "generate", label: "Generate", helper: "Can generate payslips" },
    { key: "publish", label: "Publish", helper: "Can publish payslips to employees" },
    { key: "download", label: "Download", helper: "Can download payslips" },
  ],
  Scheduler: [
    { key: "create", label: "Create", helper: "Can create schedules" },
    { key: "assign", label: "Assign", helper: "Can assign shifts" },
    { key: "publish", label: "Publish", helper: "Can publish schedules" },
  ],
  "Leave & Permissions": [
    { key: "create", label: "Create", helper: "Can create leave requests" },
    { key: "approve", label: "Approve", helper: "Can approve leave requests" },
    { key: "reject", label: "Reject", helper: "Can reject leave requests" },
    { key: "export", label: "Export", helper: "Can export leave data" },
  ],
  "Complaints Document": [
    { key: "create", label: "Create", helper: "Can create complaint documents" },
    { key: "respond", label: "Respond", helper: "Can respond to complaints" },
    { key: "close", label: "Close", helper: "Can close complaints" },
    { key: "export", label: "Export", helper: "Can export complaint and document data" },
  ],
  "Performance Review": [
    { key: "create", label: "Create", helper: "Can create performance reviews" },
    { key: "comment", label: "Comment", helper: "Can comment on performance reviews" },
    { key: "approve", label: "Approve", helper: "Can approve performance reviews" },
    { key: "export", label: "Export", helper: "Can export performance review data" },
  ],
  "Goals Review": [
    { key: "create", label: "Create", helper: "Can create goals" },
    { key: "comment", label: "Comment", helper: "Can comment on goals" },
    { key: "approve", label: "Approve", helper: "Can approve goals" },
    { key: "export", label: "Export", helper: "Can export goals data" },
  ],
  "Job Portal": [
    { key: "create", label: "Create", helper: "Can create job postings" },
    { key: "publish", label: "Publish", helper: "Can publish job postings" },
    { key: "export", label: "Export", helper: "Can export job data" },
  ],
  Onboarding: [
    { key: "create", label: "Create", helper: "Can create onboarding records" },
    { key: "assign", label: "Assign", helper: "Can assign onboarding tasks" },
    { key: "approve", label: "Approve", helper: "Can approve onboarding records" },
  ],
  Offboarding: [
    { key: "create", label: "Create", helper: "Can create offboarding records" },
    { key: "approve", label: "Approve", helper: "Can approve offboarding records" },
    { key: "export", label: "Export", helper: "Can export offboarding data" },
  ],
};
const PERFORMED_BY = "thangajanani";
const DEMO_SEED_ENABLED = true;
// TEMP DEMO DATA, remove before connecting the API
const DEMO_ACTIVITY_LOG = [
  { id: "demo-log-1", timestamp: "2026-12-09T09:15:00.000Z", action: "Granted", performedBy: "thangajanani", userId: "user-kumar", module: "Timesheet", resource: "Navin's Timesheet", accessTypes: ["view", "edit"], fields: ["Working Hours"], expiry: "2026-12-31" },
  { id: "demo-log-2", timestamp: "2026-12-08T14:40:00.000Z", action: "Updated", performedBy: "thangajanani", userId: "user-ravi", module: "Payslip", resource: "All Payslips", accessTypes: ["view", "edit"], fields: [], expiry: null },
  { id: "demo-log-3", timestamp: "2026-12-07T11:20:00.000Z", action: "Revoked", performedBy: "thangajanani", userId: "user-priya", module: "Scheduler", resource: "Arun's Schedule", accessTypes: ["edit"], fields: [], expiry: null },
  { id: "demo-log-4", timestamp: "2026-12-06T16:05:00.000Z", action: "Restored", performedBy: "thangajanani", userId: "user-surya", module: "Timesheet", resource: "All Employees", accessTypes: ["view"], fields: ["All Columns"], expiry: null },
  { id: "demo-log-5", timestamp: "2026-12-05T10:30:00.000Z", action: "Granted", performedBy: "thangajanani", userId: "user-arun", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], fields: [], expiry: "2026-12-20" },
  { id: "demo-log-6", timestamp: "2026-12-04T13:10:00.000Z", action: "Updated", performedBy: "thangajanani", userId: "user-kumar", module: "Payslip", resource: "Priya's Payslip", accessTypes: ["view"], fields: [], expiry: null },
  { id: "demo-log-7", timestamp: "2026-12-03T08:50:00.000Z", action: "Revoked", performedBy: "thangajanani", userId: "user-ravi", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], fields: [], expiry: null },
  { id: "demo-log-8", timestamp: "2026-12-02T17:25:00.000Z", action: "Restored", performedBy: "thangajanani", userId: "user-priya", module: "Payslip", resource: "Priya's Payslip", accessTypes: ["view"], fields: [], expiry: null },
];
// TEMP DEMO DATA, remove before connecting the API
const DEMO_EXTRA_RULES = [
  { id: "demo-rule-1", user: "user-kumar", module: "Timesheet", accessTypes: ["edit"], employeeScope: "specific employee", employee: "user-navin", timesheet: "", fieldMode: "specific", fields: ["Working Hours"], applyTo: "only this employee", group: "", expiry: "2026-12-31" },
  { id: "demo-rule-2", user: "user-ravi", module: "Payslip", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: "2026-12-02" },
  { id: "demo-rule-3", user: "user-priya", module: "Scheduler", accessTypes: ["edit"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null },
  { id: "demo-rule-4", user: "user-arun", module: "Timesheet", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null },
];
const ROLE_PRESETS = { Viewer: ["view"], Editor: ["view", "edit"], Manager: ["view", "edit", "delete"], Custom: [] };
const MODULE_CONFIG = [
  { key: "Organization & People", title: "Organization & People Permissions", subtitle: "Manage access to organizations, users and roles", resourceNoun: "Organization", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: Building2, description: "Manage access to organizations, users and roles" },
  { key: "Timesheet", title: "Timesheet Permissions", subtitle: "Set granular access for timesheet data", resourceNoun: "Timesheet", hasFields: true, fields: ["Working Hours", "Break Hours", "Remarks", "Status", "Date", "Overtime"], columns: ["User", "Resource", "Field / Column", "Access Type", "Actions"], employee: "user-navin", Icon: CalendarDays, description: "Control who can view, edit or manage timesheets" },
  { key: "Payslip", title: "Payslip Permissions", subtitle: "Manage access to payslip data", resourceNoun: "Payslip", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-priya", Icon: Wallet, description: "Manage payslip access and actions" },
  { key: "Scheduler", title: "Scheduler Permissions", subtitle: "Manage access to schedules", resourceNoun: "Schedule", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-arun", Icon: Clock3, description: "Control schedule access and modifications" },
  { key: "Leave & Permissions", title: "Leave & Permissions Permissions", subtitle: "Manage access to leave and permissions", resourceNoun: "Leave Request", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: CalendarDays, description: "Manage leave and permission settings" },
  { key: "Complaints Document", title: "Complaints Document Permissions", subtitle: "Manage access to complaints and documents", resourceNoun: "Document", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: FileText, description: "Access to complaints and documents" },
  { key: "Performance Review", title: "Performance Review Permissions", subtitle: "Manage performance review access", resourceNoun: "Performance Review", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: Brain, description: "Manage performance review access" },
  { key: "Goals Review", title: "Goals Review Permissions", subtitle: "Manage goals review access", resourceNoun: "Goal", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: Target, description: "Control goals review permissions" },
  { key: "Job Portal", title: "Job Portal Permissions", subtitle: "Manage job portal access", resourceNoun: "Job Posting", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: Briefcase, description: "Manage job portal access" },
  { key: "Onboarding", title: "Onboarding Permissions", subtitle: "Manage onboarding access", resourceNoun: "Onboarding Record", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: UserRoundPlus, description: "Control onboarding access" },
  { key: "Offboarding", title: "Offboarding Permissions", subtitle: "Manage offboarding access", resourceNoun: "Offboarding Record", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "user-navin", Icon: UserRoundMinus, description: "Manage offboarding access" },
];

const SAMPLE_DATA = {
  rules: {
    Timesheet: [
      { id: "ts-1", user: "user-kumar", module: "Timesheet", accessTypes: ["view", "edit", "delete"], employeeScope: "specific timesheet", employee: "user-navin", timesheet: "Navin's Timesheet", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ts-2", user: "user-ravi", module: "Timesheet", accessTypes: ["edit"], employeeScope: "specific employee", employee: "user-navin", timesheet: "", fieldMode: "specific", fields: ["Working Hours"], applyTo: "only this employee", group: "" },
      { id: "ts-3", user: "user-priya", module: "Timesheet", accessTypes: ["view"], employeeScope: "specific employee", employee: "user-navin", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ts-4", user: "user-surya", module: "Timesheet", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
    Payslip: [
      { id: "ps-1", user: "user-kumar", module: "Payslip", accessTypes: ["view"], employeeScope: "specific employee", employee: "user-priya", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ps-2", user: "user-ravi", module: "Payslip", accessTypes: ["edit"], employeeScope: "specific employee", employee: "user-priya", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ps-3", user: "user-arun", module: "Payslip", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
    Scheduler: [
      { id: "sc-1", user: "user-kumar", module: "Scheduler", accessTypes: ["edit"], employeeScope: "specific employee", employee: "user-arun", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "sc-2", user: "user-priya", module: "Scheduler", accessTypes: ["view"], employeeScope: "specific employee", employee: "user-arun", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "sc-3", user: "user-ravi", module: "Scheduler", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
  },
  selections: {
    Timesheet: { employee: "user-navin" },
    Payslip: { employee: "user-priya" },
    Scheduler: { employee: "user-arun" },
  },
};

function globalDemoRules() {
  const seeded = DEMO_EXTRA_RULES.reduce((current, rule) => ({ ...current, [rule.module]: [...(current[rule.module] || []), rule] }), SAMPLE_DATA.rules);
  return Object.fromEntries(MODULE_CONFIG.map((moduleConfig, moduleIndex) => {
    const existing = seeded[moduleConfig.key] || [];
    const additions = Array.from({ length: Math.max(0, 3 - existing.length) }, (_, offset) => {
      const index = existing.length + offset;
      return {
        id: `demo-${moduleIndex}-${index}`,
        user: PERMISSION_USERS[(moduleIndex * 3 + index) % PERMISSION_USERS.length].id,
        module: moduleConfig.key,
        accessTypes: [["view"], ["view", "edit"], ["view", "edit", "delete"]][index % 3],
        employeeScope: index % 3 === 2 ? "all" : "specific employee",
        employee: index % 3 === 2 ? "" : PERMISSION_USERS[(moduleIndex + index + 1) % PERMISSION_USERS.length].id,
        timesheet: "",
        fieldMode: "all",
        fields: [],
        applyTo: index % 3 === 2 ? "all employees" : "only this employee",
        group: "",
      };
    });
    return [moduleConfig.key, [...existing, ...additions]];
  }));
}

const emptyForm = (module) => ({ user: "", module, employeeScope: "specific employee", employee: "", timesheet: "", accessTypes: [], role: "Custom", fieldMode: "all", fields: [], applyTo: "only this employee", group: "", expiry: "" });
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const advancedTypesFor = (module) => ACCESS_TYPES_BY_MODULE[module] || [];
const orderedAccessTypes = (types, module) => [
  ...ACCESS_TYPES.filter((type) => types.includes(type)),
  ...advancedTypesFor(module).map(({ key }) => key).filter((type) => types.includes(type)),
];
const andList = (items) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const accessChips = (types, module) => orderedAccessTypes(types, module).map((type) => <span key={type} className={`perm-chip perm-chip-${ACCESS_TYPES.includes(type) ? type : "advanced"}`}>{titleCase(type)}</span>);
const localDateString = (date = new Date()) => { const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 10); };
const formatDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Never";
const roleForAccess = (accessTypes) => Object.entries(ROLE_PRESETS).find(([role, types]) => role !== "Custom" && types.length === accessTypes.length && types.every((type) => accessTypes.includes(type)))?.[0] || "Custom";
const logTime = (timestamp) => { const date = new Date(timestamp); return `${date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}, ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`; };

function PermissionPersonPicker({ value, onChange, placeholder, id, people = PERMISSION_USERS, includeAll = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const allEmployeesOption = { id: "all", name: "All employees" };
  const selected = value === "all" && includeAll ? allEmployeesOption : people.find((person) => person.id === value);
  const needle = query.trim().toLowerCase();
  const filteredPeople = people.filter((person) => !needle || person.name.toLowerCase().includes(needle));
  const pickerOptions = includeAll ? [allEmployeesOption, ...filteredPeople] : filteredPeople;
  useEffect(() => { if (open) requestAnimationFrame(() => searchRef.current?.focus()); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); requestAnimationFrame(() => rootRef.current?.querySelector("[role=combobox]")?.focus()); } };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);
  useEffect(() => setHighlightedIndex(0), [query, people]);
  const close = () => { setOpen(false); requestAnimationFrame(() => rootRef.current?.querySelector("[role=combobox]")?.focus()); };
  const select = () => { const person = pickerOptions[highlightedIndex]; if (person) { onChange(person.id); close(); } };
  const onKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (!open) setOpen(true); else setHighlightedIndex((index) => Math.max(0, Math.min(pickerOptions.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))); }
    else if (event.key === "Enter" && open) { event.preventDefault(); select(); }
    else if (event.key === "Escape" && open) { event.preventDefault(); close(); }
  };
  return <div className="perm-person-picker" ref={rootRef}>
    <button type="button" id={id} className="perm-person-picker-control" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-listbox`} onClick={() => setOpen((current) => !current)} onKeyDown={onKeyDown}><span className={`perm-picker-value${selected ? "" : " perm-picker-placeholder"}`}>{selected?.name || placeholder}</span><ChevronRight size={15}/></button>
    {open && <div className="perm-person-picker-panel" onKeyDown={(event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setHighlightedIndex((index) => Math.max(0, Math.min(pickerOptions.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))); }
      else if (event.key === "Enter") { event.preventDefault(); select(); }
      else if (event.key === "Escape") { event.preventDefault(); close(); }
      else if (event.key === "Tab") setOpen(false);
    }}><input ref={searchRef} className="perm-picker-search" type="search" placeholder="Search employees" value={query} onChange={(event) => setQuery(event.target.value)}/><div className="perm-picker-options perm-picker-name-list" id={`${id}-listbox`} role="listbox">{pickerOptions.length ? pickerOptions.map((person, index) => <button type="button" role="option" aria-selected={value === person.id} className={`perm-picker-option${highlightedIndex === index ? " perm-picker-option-highlighted" : ""}`} key={person.id} onMouseEnter={() => setHighlightedIndex(index)} onClick={() => { onChange(person.id); close(); }}><span className="perm-picker-name-only">{person.name}</span></button>) : <div className="perm-picker-empty">No matching employees</div>}</div></div>}
  </div>;
}

function readWorkspaceEmployees() {
  try { return JSON.parse(localStorage.getItem("lv-organization-hr-data") || "{}"); }
  catch { return {}; }
}

function permissionStorageMethod(method) {
  const prototype = window.Storage?.prototype;
  const bridge = prototype?.[Symbol.for("lernevo.organizationStorageBridge")];
  return bridge?.original?.[method] || prototype?.[method];
}

function readPermissionWorkspaceState(organizationId) {
  try {
    const getItem = permissionStorageMethod("getItem");
    const raw = getItem ? getItem.call(window.localStorage, `lernevo:permissions-ui:v1:${encodeURIComponent(organizationId || "global")}`) : null;
    return JSON.parse(raw || "null");
  }
  catch { return null; }
}

function organizationIdForPermission(organization) {
  if (organization?.id) return organization.id;
  const slug = String(organization?.name || "organization").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `org-${slug}`;
}

export function OrganizationAwarePermissions() {
  const { organization: contextOrganization } = usePermissionSystem();
  const [assignments] = useAssignments();
  const [users] = useUsers();
  const [workspaceEmployees] = useState(readWorkspaceEmployees);
  const sourceOrganization = contextOrganization;
  const organization = useMemo(() => sourceOrganization ? { ...sourceOrganization, id: organizationIdForPermission(sourceOrganization) } : null, [sourceOrganization]);
  const organizationId = organization?.id || "";
  const people = useMemo(() => {
    if (!organization) return [];
    const scoped = [];
    const directory = workspaceEmployees[organizationId] || workspaceEmployees[organization.name] || {};
    (directory.employees || []).forEach((employee, index) => scoped.push({
      id: `${organizationId}:${employee.id || `employee-${index}`}`,
      name: employee.values?.[0] || "Employee",
      email: employee.values?.[3] || "",
      employeeId: employee.id || `EMP-${index + 1}`,
      organizationId,
      organizationName: organization.name,
    }));
    assignments.filter((assignment) => assignment.organization === organization.name).forEach((assignment) => scoped.push({
      id: `${organizationId}:assignment:${assignment.id}`,
      name: assignment.userName,
      email: assignment.email || "",
      employeeId: `ASG-${assignment.id}`,
      organizationId,
      organizationName: organization.name,
    }));
    users.filter((user) => user.organization === organization.name).forEach((user) => scoped.push({
      id: `${organizationId}:user:${user.id}`,
      name: user.name,
      email: user.email || "",
      employeeId: user.code || `USR-${user.id}`,
      organizationId,
      organizationName: organization.name,
    }));
    return scoped;
  }, [organization, organizationId, assignments, users, workspaceEmployees]);
  return <Permissions key={organizationId} organization={organization} people={people} />;
}

export default function Permissions({ organization: activeOrganization = null, people: organizationPeople = null }) {
  const people = organizationPeople || PERMISSION_USERS;
  const personById = (id) => people.find((person) => person.id === id);
  const organizationName = (person) => person?.organizationName || PERMISSION_ORGANIZATIONS.find((organization) => organization.id === person?.organizationId)?.name || "";
  const personName = (id) => personById(id)?.name || "";
  const personAvatarIndex = (id) => Math.max(0, people.findIndex((person) => person.id === id)) % 5;
  const organizationScoped = Boolean(activeOrganization && organizationPeople);
  const persistenceKey = `lernevo:permissions-ui:v1:${encodeURIComponent(activeOrganization?.id || "global")}`;
  const savedWorkspaceState = readPermissionWorkspaceState(activeOrganization?.id || "global");
  const organizationSampleRules = () => {
    if (!organizationScoped || !people.length) return {};
    const sampleCount = Math.max(2, Math.min(5, Math.round((5.5 * people.length) / MODULE_CONFIG.length)));
    const accessSets = [["view"], ["view", "edit"], ["view", "edit", "delete"]];
    return Object.fromEntries(MODULE_CONFIG.map((moduleConfig, moduleIndex) => [moduleConfig.key, Array.from({ length: sampleCount }, (_, index) => {
      const fields = moduleConfig.key === "Timesheet" && index > 0 ? [index % 2 ? "Working Hours" : "Approval Status"] : [];
      const accessTypes = accessSets[index % accessSets.length];
      return {
        id: `sample-${activeOrganization.id}-${moduleConfig.key.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${index + 1}`,
        user: people[(moduleIndex * sampleCount + index) % people.length].id,
        module: moduleConfig.key,
        accessTypes,
        employeeScope: index % accessSets.length === 2 ? "all" : "specific employee",
        employee: index % accessSets.length === 2 ? "" : people[(moduleIndex + index + 1) % people.length].id,
        timesheet: "",
        fieldMode: fields.length ? "specific" : "all",
        fields,
        applyTo: index % accessSets.length === 2 ? "all employees" : "only this employee",
        group: "",
        organizationId: activeOrganization.id,
        expiry: index === 1 && moduleConfig.key === "Timesheet" ? "2026-11-30" : null,
      };
    })]));
  };
  const [selectedModule, setSelectedModule] = useState("Timesheet");
  const [rules, setRules] = useState(() => {
    const generatedRules = !DEMO_SEED_ENABLED ? SAMPLE_DATA.rules : organizationScoped ? organizationSampleRules() : globalDemoRules();
    const savedRuleList = Object.values(savedWorkspaceState?.rules || {}).flat();
    const isGeneratedOrganizationData = organizationScoped && savedRuleList.length > 0
      && savedRuleList.every((rule) => String(rule.id).startsWith(`sample-${activeOrganization.id}-`));
    const expectedOrganizationSampleCount = Math.max(2, Math.min(5, Math.round((5.5 * people.length) / MODULE_CONFIG.length))) * MODULE_CONFIG.length;
    const savedResourcesComplete = MODULE_CONFIG.every((moduleConfig) => (savedWorkspaceState?.rules?.[moduleConfig.key] || []).length >= 2);
    if (savedWorkspaceState?.rules && savedWorkspaceState.demoDataVersion >= 9 && savedResourcesComplete
      && (!isGeneratedOrganizationData || savedRuleList.length === expectedOrganizationSampleCount)) return savedWorkspaceState.rules;
    if (isGeneratedOrganizationData) return generatedRules;
    if (savedWorkspaceState?.rules) return Object.fromEntries(MODULE_CONFIG.map((moduleConfig) => {
      const existing = savedWorkspaceState.rules[moduleConfig.key] || [];
      const knownIds = new Set(existing.map((rule) => rule.id));
      return [moduleConfig.key, [...existing, ...(generatedRules[moduleConfig.key] || []).filter((rule) => !knownIds.has(rule.id))]];
    }));
    return generatedRules;
  });
  const [selections, setSelections] = useState(() => {
    const defaults = Object.fromEntries(MODULE_CONFIG.map((moduleConfig) => [moduleConfig.key, { employee: organizationScoped ? "all" : (SAMPLE_DATA.selections[moduleConfig.key]?.employee || moduleConfig.employee) }]));
    if (!savedWorkspaceState?.selections) return defaults;
    if (organizationScoped || savedWorkspaceState.demoDataVersion >= 7) return savedWorkspaceState.selections;
    return Object.fromEntries(MODULE_CONFIG.map((moduleConfig) => {
      const saved = savedWorkspaceState.selections[moduleConfig.key] || defaults[moduleConfig.key];
      const oldDefault = SAMPLE_DATA.selections[moduleConfig.key]?.employee || moduleConfig.employee;
      return [moduleConfig.key, { ...saved, employee: saved.employee === oldDefault ? "all" : saved.employee }];
    }));
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [form, setForm] = useState(() => emptyForm("Timesheet"));
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [showAdvancedAccess, setShowAdvancedAccess] = useState(false);
  const [activeTab, setActiveTab] = useState("Modules");
  const [tableFilters, setTableFilters] = useState(() => Object.fromEntries(MODULE_CONFIG.map((item) => [item.key, { search: "", access: "All access", status: "All" }])));
  const [effectiveUser, setEffectiveUser] = useState(() => (organizationScoped ? people[0]?.id : people.find((person) => person.id === "user-priya")?.id || people[0]?.id) || "");
  const [conflictResolution, setConflictResolution] = useState("update");
  const [activityLog, setActivityLog] = useState(() => savedWorkspaceState?.activityLog || (organizationScoped && people.length
    ? Array.from({ length: 7 }, (_, index) => ({
      id: `sample-${activeOrganization.id}-log-${index + 1}`,
      timestamp: `2026-12-${String(9 - index).padStart(2, "0")}T${String(9 + index).padStart(2, "0")}:${index % 2 ? "40" : "15"}:00.000Z`,
      action: ["Granted", "Updated", "Revoked", "Granted", "Restored", "Updated", "Revoked"][index],
      performedBy: "Org Admin",
      userId: people[index % people.length].id,
      module: MODULE_CONFIG[(index + 1) % MODULE_CONFIG.length].key,
      resource: index % 3 === 2 ? "All employees" : `${people[(index + 1) % people.length].name}'s access`,
      accessTypes: [["view"], ["view", "edit"], ["edit"]][index % 3],
      fields: index % 2 ? ["Working Hours"] : [],
      expiry: null,
    }))
    : (DEMO_SEED_ENABLED && !organizationScoped ? DEMO_ACTIVITY_LOG : [])));
  const [pendingDelete, setPendingDelete] = useState(null);
  const [toast, setToast] = useState(null);
  const addButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const removeButtonRef = useRef(null);
  const deleteReturnRef = useRef(null);
  const toastUndoRef = useRef(null);
  const previousModalOpen = useRef(false);
  const config = MODULE_CONFIG.find((item) => item.key === selectedModule);
  const modalConfig = MODULE_CONFIG.find((item) => item.key === form.module) || MODULE_CONFIG[4];

  useEffect(() => {
    try {
      const setItem = permissionStorageMethod("setItem");
      if (setItem) setItem.call(window.localStorage, persistenceKey, JSON.stringify({ rules, selections, activityLog, demoDataVersion: 9 }));
    }
    catch { /* Keep the current permission workspace usable when storage is unavailable. */ }
  }, [persistenceKey, rules, selections, activityLog]);
  const activeConflict = useMemo(() => {
    if (!modalOpen || !form.user) return null;
    return (rules[form.module] || []).find((rule) => rule.id !== editingRuleId && rule.user === form.user && rule.employeeScope === form.employeeScope && (form.employeeScope === "all" || rule.employee === form.employee) && (form.employeeScope !== "specific timesheet" || rule.timesheet === form.timesheet)) || null;
  }, [modalOpen, form, rules, editingRuleId]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeModal();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); };
  }, [modalOpen]);

  useEffect(() => {
    setConflictResolution("update");
  }, [activeConflict?.id]);

  useEffect(() => {
    if (previousModalOpen.current && !modalOpen) addButtonRef.current?.focus();
    previousModalOpen.current = modalOpen;
  }, [modalOpen]);

  useEffect(() => {
    if (!pendingDelete) return undefined;
    const frame = requestAnimationFrame(() => removeButtonRef.current?.focus());
    const onKeyDown = (event) => { if (event.key === "Escape") closeDeleteDialog(); };
    document.addEventListener("keydown", onKeyDown);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", onKeyDown); };
  }, [pendingDelete]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!pendingDelete && deleteReturnRef.current) {
      const target = deleteReturnRef.current;
      deleteReturnRef.current = null;
      requestAnimationFrame(() => {
        if (target.isConnected) target.focus();
        else toastUndoRef.current?.focus();
      });
    }
  }, [pendingDelete, toast]);

  function closeModal() {
    setModalOpen(false);
    setEditingRuleId(null);
  }

  function closeDeleteDialog() {
    setPendingDelete(null);
  }

  function makeLogEntry(action, rule) {
    const ruleConfig = MODULE_CONFIG.find((item) => item.key === rule.module);
    return {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(), action, performedBy: PERFORMED_BY,
      userId: rule.user, module: rule.module, resource: resourceFor(rule, ruleConfig),
      accessTypes: [...rule.accessTypes],
      fields: rule.fieldMode === "all" ? (ruleConfig.hasFields ? ["All Columns"] : []) : [...rule.fields],
      expiry: rule.expiry || null,
    };
  }

  function startAdd() {
    setEditingRuleId(null);
    setShowMoreFields(false);
    setShowAdvancedAccess(false);
    setForm(emptyForm(selectedModule || "Timesheet"));
    setModalOpen(true);
  }

  function startEdit(rule) {
    setEditingRuleId(rule.id);
    setShowMoreFields(rule.fields.some((field) => !["Working Hours", "Break Hours", "Remarks", "Status"].includes(field)));
    setForm({ ...rule, role: roleForAccess(rule.accessTypes), expiry: rule.expiry || "", accessTypes: [...rule.accessTypes], fields: [...rule.fields] });
    setShowAdvancedAccess(orderedAccessTypes(rule.accessTypes, rule.module).some((type) => !ACCESS_TYPES.includes(type)));
    setModalOpen(true);
  }

  function changeModalModule(nextModule) {
    const nextAdvancedKeys = advancedTypesFor(nextModule).map(({ key }) => key);
    const accessTypes = form.accessTypes.filter((type) => ACCESS_TYPES.includes(type) || nextAdvancedKeys.includes(type));
    setForm({ ...emptyForm(nextModule), user: form.user, accessTypes, role: roleForAccess(accessTypes) });
    setShowMoreFields(false);
    setShowAdvancedAccess(accessTypes.some((type) => nextAdvancedKeys.includes(type)));
  }

  function changeAccessType(type, checked) {
    setForm((current) => {
      const accessTypes = checked ? [...current.accessTypes, type] : current.accessTypes.filter((item) => item !== type);
      return { ...current, accessTypes, role: roleForAccess(accessTypes) };
    });
    if (checked && !ACCESS_TYPES.includes(type)) setShowAdvancedAccess(true);
  }

  function changeForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function saveRule() {
    const valid = form.user && form.accessTypes.length && (form.employeeScope !== "specific employee" || form.employee) && (form.employeeScope !== "specific timesheet" || (form.employee && form.timesheet)) && (!modalConfig.hasFields || form.fieldMode !== "specific" || form.fields.length) && (form.applyTo !== "custom group" || form.group);
    if (!valid) return;
    if (form.expiry && form.expiry < localDateString()) return;
    const collision = (rules[form.module] || []).find((rule) => rule.id !== editingRuleId && rule.user === form.user && rule.employeeScope === form.employeeScope && (form.employeeScope === "all" || rule.employee === form.employee) && (form.employeeScope !== "specific timesheet" || rule.timesheet === form.timesheet));
    const updateRuleId = collision && conflictResolution === "update" ? collision.id : editingRuleId;
    const nextRule = { ...form, id: updateRuleId || `rule-${Date.now()}`, module: form.module, organizationId: activeOrganization?.id || null, expiry: form.expiry || null };
    setRules((current) => {
      if (!updateRuleId) return { ...current, [form.module]: [...(current[form.module] || []), nextRule] };
      const originalModule = Object.keys(current).find((moduleName) => (current[moduleName] || []).some((rule) => rule.id === updateRuleId)) || form.module;
      if (originalModule === form.module) return { ...current, [form.module]: (current[form.module] || []).map((rule) => rule.id === updateRuleId ? nextRule : rule) };
      return { ...current, [originalModule]: (current[originalModule] || []).filter((rule) => rule.id !== updateRuleId), [form.module]: [...(current[form.module] || []), nextRule] };
    });
    const targetConfig = MODULE_CONFIG.find((item) => item.key === form.module);
    setSelections((current) => ({ ...current, [form.module]: { ...current[form.module], employee: nextRule.employeeScope === "all" ? (current[form.module]?.employee || targetConfig.employee) : nextRule.employee } }));
    setActivityLog((current) => [makeLogEntry(updateRuleId ? "Updated" : "Granted", nextRule), ...current]);
    setSelectedModule(form.module);
    closeModal();
  }

  function openDeleteDialog(event, rule) {
    deleteReturnRef.current = event.currentTarget;
    const moduleRules = rules[rule.module] || [];
    setPendingDelete({ rule, module: rule.module, index: moduleRules.findIndex((item) => item.id === rule.id) });
  }

  function removeRule() {
    if (!pendingDelete) return;
    const { rule, module: ruleModule, index } = pendingDelete;
    setRules((current) => ({ ...current, [ruleModule]: (current[ruleModule] || []).filter((item) => item.id !== rule.id) }));
    setActivityLog((current) => [makeLogEntry("Revoked", rule), ...current]);
    setToast({ rule, module: ruleModule, index });
    setPendingDelete(null);
  }

  function undoRemoval() {
    if (!toast) return;
    const { rule, module: ruleModule, index } = toast;
    setRules((current) => {
      const nextModuleRules = [...(current[ruleModule] || [])];
      nextModuleRules.splice(Math.max(0, Math.min(index, nextModuleRules.length)), 0, rule);
      return { ...current, [ruleModule]: nextModuleRules };
    });
    setActivityLog((current) => [makeLogEntry("Restored", rule), ...current]);
    setToast(null);
  }

  const organizationPeopleIds = new Set(people.map((person) => person.id));
  const employeeFilteredRules = useMemo(() => {
    if (!config) return [];
    const savedEmployee = selections[selectedModule]?.employee;
    const employee = organizationScoped && savedEmployee !== "all" && !organizationPeopleIds.has(savedEmployee)
      ? "all"
      : (savedEmployee || config.employee);
    return (rules[selectedModule] || []).filter((rule) => organizationPeopleIds.has(rule.user) && (employee === "all" || rule.employeeScope === "all" || rule.applyTo === "all employees" || rule.employee === employee));
  }, [config, rules, selectedModule, selections, people]);

  const currentFilters = tableFilters[selectedModule] || { search: "", access: "All access", status: "All" };
  const savedEmployeeSelection = selections[selectedModule]?.employee;
  const selectedEmployee = organizationScoped && savedEmployeeSelection !== "all" && !organizationPeopleIds.has(savedEmployeeSelection)
    ? "all"
    : (savedEmployeeSelection || config?.employee || "");
  const hasTableFilters = Boolean(currentFilters.search.trim() || currentFilters.access !== "All access" || currentFilters.status !== "All");
  const moduleRules = (rules[selectedModule] || []).filter((rule) => organizationPeopleIds.has(rule.user));
  const visibleRules = employeeFilteredRules.filter((rule) => {
    const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString());
    const searchText = currentFilters.search.trim().toLowerCase();
    const searchable = [personName(rule.user), resourceFor(rule, config), fieldsFor(rule, config)].join(" ").toLowerCase();
    return (!searchText || searchable.includes(searchText))
      && (currentFilters.access === "All access" || rule.accessTypes.includes(currentFilters.access.toLowerCase()))
      && (currentFilters.status === "All" || (currentFilters.status === "Expired" ? isExpired : !isExpired));
  });

  function resourceFor(rule, currentConfig) {
    if (rule.employeeScope === "all") return currentConfig.key === "Timesheet" ? "All Employees" : `All ${currentConfig.resourceNoun}s`;
    if (rule.employeeScope === "specific timesheet" && rule.timesheet) return rule.timesheet;
    return `${personName(rule.employee)}'s ${currentConfig.resourceNoun}`;
  }

  function fieldsFor(rule, moduleConfig = null) {
    const currentConfig = moduleConfig || MODULE_CONFIG.find((item) => item.key === rule.module) || config;
    if (!currentConfig?.hasFields) return "-";
    if (rule.id === "ts-1") return "-";
    if (rule.fieldMode === "all") return organizationScoped ? "All Fields" : "All Columns";
    return rule.fields.length ? rule.fields.join(", ") : "-";
  }

  function moduleRow(moduleConfig) {
    const Icon = moduleConfig.Icon;
    return <button type="button" key={moduleConfig.key} className={`perm-module-row${selectedModule === moduleConfig.key ? " perm-module-row-selected" : ""}`} onClick={() => { setSelectedModule(moduleConfig.key); setActiveTab("Modules"); }} aria-current={selectedModule === moduleConfig.key ? "page" : undefined}>
      <span className="perm-module-icon"><Icon size={18} strokeWidth={2.2}/></span><span className="perm-module-copy"><b>{moduleConfig.key}</b><small>{moduleConfig.description}</small></span><ChevronRight className="perm-module-chevron" size={18}/>
    </button>;
  }

  const specificTimesheet = form.employee ? [`${personName(form.employee)}'s Timesheet`, `${personName(form.employee)}'s Timesheet — Current period`] : [];
  const summaryResource = form.employeeScope === "all" ? `all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : form.employeeScope === "specific timesheet" ? (form.timesheet || `${personName(form.employee) || "Selected employee"}'s timesheet`) : (form.employee ? `${personName(form.employee)}'s ${modalConfig.resourceNoun.toLowerCase()}` : `selected ${modalConfig.resourceNoun.toLowerCase()}`);
  const summaryAccessTypes = orderedAccessTypes(form.accessTypes, form.module).map(titleCase).join(" + ") || "None selected";
  const summaryAccess = form.role !== "Custom" ? `${summaryAccessTypes} (${form.role})` : summaryAccessTypes;
  const summaryFields = form.fieldMode === "all" ? "All Columns" : (form.fields.join(", ") || "No fields selected");
  const summaryScope = form.applyTo === "custom group" ? `Custom Group${form.group ? ` · ${form.group}` : ""}` : titleCase(form.applyTo);
  const expiredForm = Boolean(form.expiry && form.expiry <= localDateString());
  const confirmation = expiredForm ? `${personName(form.user) || "This user's"} access to ${summaryResource} expired on ${formatDate(form.expiry)}.` : `${personName(form.user) || "The selected user"} will be able to ${form.accessTypes.length ? andList(orderedAccessTypes(form.accessTypes, form.module)) : "..."} ${form.employeeScope === "all" ? `all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : `only ${summaryResource}`}${modalConfig.hasFields && form.fieldMode === "specific" ? " for selected fields" : ""}.`;
  const canSave = Boolean(form.user && form.accessTypes.length && (form.employeeScope !== "specific employee" || form.employee) && (form.employeeScope !== "specific timesheet" || (form.employee && form.timesheet)) && (!modalConfig.hasFields || form.fieldMode !== "specific" || form.fields.length) && (form.applyTo !== "custom group" || form.group) && (!form.expiry || form.expiry >= localDateString()));
  const effectiveRules = effectiveUser ? MODULE_CONFIG.flatMap((moduleConfig) => (rules[moduleConfig.key] || []).filter((rule) => organizationPeopleIds.has(rule.user) && rule.user === effectiveUser).map((rule) => ({ rule, moduleConfig }))) : [];
  const effectiveModules = [...new Set(effectiveRules.map(({ rule }) => rule.module))];
  const effectiveView = <section className="perm-logs-view perm-effective-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Resources</button><button type="button" onClick={() => setActiveTab("Access Logs")}>Access Logs</button><button type="button" className="perm-tab-active" aria-current="page">Effective Access</button></nav></header><div className="perm-effective-body"><label className="perm-effective-user">Select User<PermissionPersonPicker id="effective-user-picker" value={effectiveUser} onChange={setEffectiveUser} placeholder="Select user" people={people}/></label>{!effectiveUser ? <div className="perm-logs-empty">Select a user to see their access</div> : effectiveRules.length === 0 ? <div className="perm-logs-empty">{personName(effectiveUser)} has no access rules yet</div> : <><p className="perm-effective-summary">{personName(effectiveUser)} has {effectiveRules.length} access rules across {effectiveModules.length} modules.</p><div className="perm-log-table-wrap"><table className="perm-log-table perm-effective-table"><thead><tr><th>Module</th><th>Resource</th><th>Field / Column</th><th>Access</th><th>Expiry</th></tr></thead><tbody>{effectiveModules.map((moduleName) => <React.Fragment key={moduleName}><tr className="perm-effective-group"><th colSpan="5">{moduleName}</th></tr>{effectiveRules.filter(({ rule }) => rule.module === moduleName).map(({ rule, moduleConfig }) => { const expired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={expired ? "perm-row-expired" : ""}><td>{moduleName}</td><td>{resourceFor(rule, moduleConfig)}</td><td>{fieldsFor(rule, moduleConfig)}</td><td><div className="perm-access-chips">{accessChips(rule.accessTypes, rule.module)}</div></td><td>{formatDate(rule.expiry)}{expired && <span className="perm-effective-expired">Expired</span>}</td></tr>; })}</React.Fragment>)}</tbody></table></div></>}</div></section>;
  const logView = <section className="perm-logs-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Resources</button><button type="button" className="perm-tab-active" aria-current="page">Access Logs</button><button type="button" onClick={() => setActiveTab("Effective Access")}>Effective Access</button></nav></header><div className="perm-logs-body">{activityLog.length ? <div className="perm-log-table-wrap"><table className="perm-log-table"><thead><tr>{["Time", "Action", "User", "Module", "Resource", "Access", "Performed By"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{activityLog.map((entry) => <tr key={entry.id}><td>{logTime(entry.timestamp)}</td><td><span className={`perm-log-action perm-log-action-${entry.action.toLowerCase()}`}>{entry.action}</span></td><td><span className="perm-user-cell"><b>{personName(entry.userId)}</b><small>{organizationName(personById(entry.userId))}</small></span></td><td>{entry.module}</td><td>{entry.resource}</td><td><div className="perm-access-chips">{accessChips(entry.accessTypes, entry.module)}</div>{entry.expiry && <small className="perm-log-expiry">Expires {formatDate(entry.expiry)}</small>}</td><td><span className="perm-performed-by-cell"><span className="perm-performed-by-avatar">{entry.performedBy.split(/\s+/).map((part) => part[0]).join("").slice(0, 2)}</span><span className="perm-performed-by-name">{entry.performedBy}</span></span></td></tr>)}</tbody></table></div> : <div className="perm-logs-empty">No activity yet</div>}</div></section>;

  return <main className="perm-page">
    {activeTab === "Access Logs" ? logView : activeTab === "Effective Access" ? effectiveView : <div className="perm-workspace">
      <aside className="perm-left-column">
        <section className="perm-permissions-card" aria-label="Permissions resources">
          <header className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></header>
          <nav className="perm-tabs" aria-label="Permissions views">
            <button type="button" className={activeTab === "Modules" ? "perm-tab-active" : ""} onClick={() => setActiveTab("Modules")}>Resources</button>
            <button type="button" className={activeTab === "Access Logs" ? "perm-tab-active" : ""} onClick={() => setActiveTab("Access Logs")}>Access Logs</button>
            <button type="button" className={activeTab === "Effective Access" ? "perm-tab-active" : ""} onClick={() => setActiveTab("Effective Access")}>Effective Access</button>
          </nav>
          <div className="perm-module-list">{MODULE_CONFIG.map(moduleRow)}</div>
        </section>
      </aside>

      <section className="perm-detail-card" aria-live="polite">
        {!config ? <div className="perm-empty-state"><ShieldCheck size={28}/><p>Select a module to manage permissions</p></div> : <>
          <header className="perm-detail-header"><div className="perm-detail-title"><span className="perm-detail-icon"><config.Icon size={25}/></span><div><h2>{config.title}</h2><p>{config.subtitle}</p></div></div><button type="button" ref={addButtonRef} className="perm-primary-button" onClick={startAdd}><Plus size={18}/>Add Access</button></header>
          <div className="perm-controls">
            <label className="perm-toolbar-search"><span>Search</span><input type="search" placeholder="Search by user" value={currentFilters.search} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, search: event.target.value } }))}/></label>
            <label className="perm-toolbar-employee"><span>Select Employee</span><PermissionPersonPicker id={`toolbar-employee-${selectedModule.replace(/[^a-z0-9]/gi, "-")}`} value={selectedEmployee} onChange={(employee) => setSelections((current) => ({ ...current, [selectedModule]: { ...current[selectedModule], employee } }))} placeholder="Select Employee" people={people} includeAll/></label>
            <label className="perm-toolbar-access"><span>Access type</span><select value={currentFilters.access} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, access: event.target.value } }))}><option>All access</option>{[...ACCESS_TYPES.map((type) => ({ key: type, label: titleCase(type) })), ...advancedTypesFor(selectedModule)].map((type) => <option key={type.key} value={type.key}>{type.label}</option>)}</select></label>
            <label className="perm-toolbar-status"><span>Status</span><select value={currentFilters.status} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, status: event.target.value } }))}><option>All</option><option>Active</option><option>Expired</option></select></label>
            {hasTableFilters && <button type="button" className="perm-clear-filters" onClick={() => setTableFilters((current) => ({ ...current, [selectedModule]: { search: "", access: "All access", status: "All" } }))}>Clear filters</button>}
          </div>
          {hasTableFilters && <p className="perm-result-count">Showing {visibleRules.length} of {employeeFilteredRules.length} rules</p>}
          <div className="perm-table-wrap"><table className="perm-table"><thead><tr>{config.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>
            {visibleRules.map((rule) => { const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={isExpired ? "perm-row-expired" : ""}><td><span className="perm-employee-cell"><span className={`perm-avatar perm-avatar-${personAvatarIndex(rule.user)}`}>{personName(rule.user).charAt(0)}</span><span className="perm-user-cell"><b>{personName(rule.user)}</b><small>{organizationName(personById(rule.user))}</small></span></span></td><td>{resourceFor(rule, config)}{rule.id === "ts-1" && <small className="perm-resource-note">(All Columns)</small>}</td>{config.hasFields && <td>{fieldsFor(rule, config)}</td>}<td><div className="perm-access-chips">{orderedAccessTypes(rule.accessTypes, rule.module).map((type) => <span key={type} className={`perm-chip perm-chip-${ACCESS_TYPES.includes(type) ? type : "advanced"}`}>{titleCase(type)}</span>)}<span className={`perm-status-badge${isExpired ? " is-expired" : " is-active"}`}>{isExpired ? "Expired" : "Active"}</span></div>{rule.expiry && <small className="perm-expiry-line">Expires {formatDate(rule.expiry)}</small>}</td><td><div className="perm-row-actions"><button type="button" aria-label={`Edit ${personName(rule.user)} access`} onClick={() => startEdit(rule)}><Pencil size={18}/></button><button type="button" className="perm-delete-action" aria-label={`Delete ${personName(rule.user)} access`} onClick={(event) => openDeleteDialog(event, rule)}><Trash2 size={18}/></button></div></td></tr>; })}
            {!visibleRules.length && <tr><td colSpan={config.columns.length} className="perm-no-rules">{moduleRules.length ? "No matching access rules" : "No access rules yet"}</td></tr>}
          </tbody></table></div>
          {!organizationScoped && config.key === "Timesheet" && <aside className="perm-note"><Info size={18}/><p><b>Note</b><span>Kumar can only edit Navin's Timesheet. &nbsp;Ravi can edit only the Working Hours column.</span></p></aside>}
        </>}
      </section>
    </div>}

    {modalOpen && <div className="perm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
      <section className="perm-modal" role="dialog" aria-modal="true" aria-labelledby="perm-modal-title" ref={dialogRef}>
        <header className="perm-modal-header"><span className="perm-modal-plus"><Plus size={25}/></span><div><h2 id="perm-modal-title">{editingRuleId ? "Edit Access" : "Add Access"}</h2><p>Grant specific permission for a resource and field</p></div><button type="button" className="perm-modal-close" aria-label="Close" onClick={closeModal}><X size={22}/></button></header>
        <div className={`perm-modal-grid${modalConfig.hasFields ? " perm-modal-has-fields" : " perm-modal-no-fields"}`}>
          <div className="perm-form-column">
            <label className="perm-field-label">Grant Access To<PermissionPersonPicker id="grant-user-picker" value={form.user} onChange={(user) => changeForm("user", user)} placeholder="Select user" people={people}/></label>
            <fieldset className="perm-fieldset"><legend>1. Select Resource</legend><label className="perm-module-select"><span className="perm-module-select-icon"><modalConfig.Icon size={21}/></span><select value={form.module} onChange={(event) => changeModalModule(event.target.value)}>{MODULE_CONFIG.map((item) => <option key={item.key} value={item.key}>{item.key}</option>)}</select><ChevronRight size={17}/></label></fieldset>
            <fieldset className="perm-fieldset"><legend>2. Select Employee / Resource</legend><div className="perm-radio-list">
              {[{ value: "all", label: "All Employees" }, { value: "specific employee", label: "Specific Employee" }, ...(modalConfig.hasFields ? [{ value: "specific timesheet", label: "Specific Timesheet" }] : [])].map((option) => <label className="perm-radio-option" key={option.value}><input type="radio" name="perm-resource-scope" checked={form.employeeScope === option.value} onChange={() => changeForm("employeeScope", option.value)}/><span>{option.label}</span>{option.value === "specific employee" && form.employeeScope === option.value && <PermissionPersonPicker id={`form-employee-picker-${option.value.replace(/[^a-z0-9]/gi, "-")}`} value={form.employee} onChange={(employee) => changeForm("employee", employee)} placeholder="Select Employee" people={people}/>}{option.value === "specific timesheet" && form.employeeScope === option.value && <><PermissionPersonPicker id="form-timesheet-employee-picker" value={form.employee} onChange={(employee) => { changeForm("employee", employee); changeForm("timesheet", ""); }} placeholder="Select Employee" people={people}/><select aria-label="Select Timesheet (Optional)" value={form.timesheet} onChange={(event) => changeForm("timesheet", event.target.value)}><option value="">Select Timesheet (Optional)</option>{specificTimesheet.map((item) => <option key={item}>{item}</option>)}</select></>}</label>)}
            </div></fieldset>
            <fieldset className="perm-fieldset"><legend>3. Select Access Type</legend>
              <label className="perm-role-label">Role<select value={form.role} onChange={(event) => { const role = event.target.value; setForm((current) => ({ ...current, role, accessTypes: role === "Custom" ? current.accessTypes : [...ROLE_PRESETS[role]] })); }}><option>Viewer</option><option>Editor</option><option>Manager</option><option>Custom</option></select></label>
              <small className="perm-access-group-title">Basic</small>
              <div className="perm-access-options">{ACCESS_TYPES.map((type) => <label key={type}><input type="checkbox" checked={form.accessTypes.includes(type)} onChange={(event) => changeAccessType(type, event.target.checked)}/><b>{titleCase(type)}</b><span>{type === "view" ? "Can view the data" : type === "edit" ? "Can modify the data" : "Can delete the data"}</span></label>)}</div>
              <div className="perm-advanced-access">
                <button type="button" className="perm-advanced-toggle" aria-expanded={showAdvancedAccess} aria-controls="perm-advanced-access-options" onClick={() => setShowAdvancedAccess((expanded) => !expanded)}><span>Advanced</span><ChevronRight size={15}/></button>
                {showAdvancedAccess && <div className="perm-access-options" id="perm-advanced-access-options">{advancedTypesFor(form.module).map(({ key, label, helper }) => <label key={key}><input type="checkbox" checked={form.accessTypes.includes(key)} onChange={(event) => changeAccessType(key, event.target.checked)}/><b>{label}</b><span>{helper}</span></label>)}</div>}
              </div>
            </fieldset>
          </div>

          <div className="perm-form-column perm-form-column-center">
            {modalConfig.hasFields && <fieldset className="perm-fieldset"><legend>4. Select Fields (Optional) <Info size={16}/></legend><div className="perm-radio-list perm-field-mode"><label className="perm-radio-option"><input type="radio" name="perm-field-mode" checked={form.fieldMode === "all"} onChange={() => changeForm("fieldMode", "all")}/><span>All Fields (Full Access)</span></label><label className="perm-radio-option"><input type="radio" name="perm-field-mode" checked={form.fieldMode === "specific"} onChange={() => changeForm("fieldMode", "specific")}/><span>Specific Fields</span></label></div>{form.fieldMode === "specific" && <div className="perm-field-box">{modalConfig.fields.slice(0, showMoreFields ? undefined : 4).map((field) => <label key={field}><input type="checkbox" checked={form.fields.includes(field)} onChange={(event) => changeForm("fields", event.target.checked ? [...form.fields, field] : form.fields.filter((item) => item !== field))}/>{field}</label>)}{!showMoreFields && <button type="button" className="perm-more-fields" onClick={() => setShowMoreFields(true)}><Plus size={14}/>2 more fields</button>}</div>}</fieldset>}
            <fieldset className="perm-fieldset"><legend>{modalConfig.hasFields ? "5." : "4."} Apply To</legend><div className="perm-radio-list">{[{ value: "only this employee", label: "Only this Employee" }, { value: "all employees", label: "All Employees" }, { value: "custom group", label: "Custom Group" }].map((option) => <label key={option.value} className="perm-radio-option"><input type="radio" name="perm-apply-to" checked={form.applyTo === option.value} onChange={() => changeForm("applyTo", option.value)}/><span>{option.label}</span>{option.value === "custom group" && form.applyTo === option.value && <select aria-label="Select Group" value={form.group} onChange={(event) => changeForm("group", event.target.value)}><option value="">Select Group</option>{GROUPS.map((group) => <option key={group}>{group}</option>)}</select>}</label>)}</div></fieldset>
            <label className="perm-field-label perm-expiry-field">Expires On (Optional)<input type="date" min={localDateString()} value={form.expiry || ""} onChange={(event) => changeForm("expiry", event.target.value)}/><small>Leave empty for no expiry.</small></label>
          </div>

          <aside className="perm-summary-card"><header><span><ShieldCheck size={22} fill="currentColor"/></span><h3>Access Summary</h3></header><dl><dt>Resource</dt><dd>{form.module}</dd><dt>Employee</dt><dd>{form.employeeScope === "all" ? "All Employees" : form.employee ? `${personName(form.employee)} (${organizationName(personById(form.employee))})` : "Not selected"}</dd><dt>Access Type</dt><dd>{summaryAccess}</dd>{modalConfig.hasFields && <><dt>Fields</dt><dd>{summaryFields}</dd></>}<dt>Scope</dt><dd>{summaryScope}</dd><dt>Expires</dt><dd>{formatDate(form.expiry)}</dd></dl><div className="perm-success"><span><Check size={18}/></span><p>{confirmation}</p></div></aside>
        </div>
        {activeConflict && <aside className="perm-conflict-warning" role="status"><p><Info size={17}/><span>{personName(form.user)} already has access to {resourceFor(activeConflict, modalConfig)}: {orderedAccessTypes(activeConflict.accessTypes, activeConflict.module).map(titleCase).join(" + ")}.</span></p><div><label><input type="radio" name="perm-conflict-resolution" value="update" checked={conflictResolution === "update"} onChange={() => setConflictResolution("update")}/>Update existing rule</label><label><input type="radio" name="perm-conflict-resolution" value="separate" checked={conflictResolution === "separate"} onChange={() => setConflictResolution("separate")}/>Add as a separate rule</label></div></aside>}
        <footer className="perm-modal-footer"><button type="button" className="perm-secondary-button" onClick={closeModal}>Cancel</button><button type="button" className="perm-primary-button" disabled={!canSave} onClick={saveRule}><Check size={18}/>Save Access</button></footer>
      </section>
    </div>}
    {pendingDelete && <div className="perm-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeleteDialog(); }}><section className="perm-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="perm-delete-title" aria-describedby="perm-delete-description"><button type="button" className="perm-confirm-close" aria-label="Cancel removal" onClick={closeDeleteDialog}><X size={18}/></button><h2 id="perm-delete-title">Remove access?</h2><p id="perm-delete-description">{personName(pendingDelete.rule.user)} will lose {orderedAccessTypes(pendingDelete.rule.accessTypes, pendingDelete.module).map(titleCase).join(", ")} access to {resourceFor(pendingDelete.rule, MODULE_CONFIG.find((item) => item.key === pendingDelete.module))}.</p><footer><button type="button" className="perm-secondary-button" onClick={closeDeleteDialog}>Cancel</button><button type="button" className="perm-remove-button" ref={removeButtonRef} onClick={removeRule}>Remove</button></footer></section></div>}
    {toast && <div className="perm-toast" role="status" aria-live="polite"><span>Access removed</span><button type="button" ref={toastUndoRef} onClick={undoRemoval}><Undo2 size={16}/>Undo</button></div>}
  </main>;
}
