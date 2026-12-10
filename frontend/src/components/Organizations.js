import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  Plus,
  Building2,
  Eye,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowLeft,
  Users,
  CalendarDays,
  Wallet,
  FileText,
  Brain,
  Target,
  BriefcaseBusiness,
  UserRoundPlus,
  UserRoundMinus,
  ChartNoAxesCombined,
  Settings,
} from "lucide-react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useOrganizations, useAssignments, useUsers } from "./Orgstore";
import { usePermissionSystem } from "./permissionSystem";
import Timesheet from "./Timesheet";
import Leavepermission from "./Leavepermission";
import Payslip from "./Payslip";
import Document from "./Document";
import Performance from "./Performance";
import GoalsReview from "./GoalsReview";
import Jobportal from "./Jobportal";
import Onboarding from "./onboarding";
import Offboarding from "./Offboarding";
import Hrreport from "./Hrreport";
import OrganizationSettings from "./Setting";
import UserCreation from "./Usercreation";
import UserAssignments from "./UserAssignments";
import JobCode from "./jobcode";
import Permissions from "./Permissions";
import "./Organizations.css";

const STATUS_OPTIONS = ["All", "Active", "Inactive"];

// Keep the organization workspace aligned with every entry in Sidebar's HR Operations section.
const HR_MODULES = [
  { id: "scheduler", label: "Scheduler", icon: CalendarDays, columns: ["Employee", "Schedule", "Status"] },
  { id: "timesheets", label: "Timesheets", icon: CalendarDays, columns: ["Employee", "Period", "Hours"] },
  { id: "leave", label: "Leave and Permissions", icon: CalendarDays, columns: ["Employee", "Leave type", "Status"] },
  { id: "payslips", label: "Payslips", icon: Wallet, columns: ["Employee", "Pay period", "Net pay"] },
  { id: "compliance", label: "Compliance Documents", icon: FileText, columns: ["Document", "Owner", "Status"] },
  { id: "performance", label: "Performance Review", icon: Brain, columns: ["Employee", "Review cycle", "Rating"] },
  { id: "goals", label: "Goals Review", icon: Target, columns: ["Goal", "Owner", "Progress"] },
  { id: "job-portal", label: "Job Portal", icon: BriefcaseBusiness, columns: ["Position", "Department", "Status"] },
  { id: "onboarding", label: "Onboarding", icon: UserRoundPlus, columns: ["New hire", "Start date", "Stage"] },
  { id: "offboarding", label: "Offboarding", icon: UserRoundMinus, columns: ["Employee", "Last day", "Stage"] },
  { id: "reports", label: "HR Reports", icon: ChartNoAxesCombined, columns: ["Report", "Period", "Updated"] },
  { id: "settings", label: "Settings", icon: Settings, columns: ["Setting", "Value", "Status"] },
];

// Topbar title/section for every module inside the organization workspace.
// This is what keeps the Topbar in sync with the Sidebar tab you clicked.
const WORKSPACE_TITLES = {
  employees: { section: "Organization & People", title: "Employees" },
  users: { section: "Organization & People", title: "Users" },
  assignments: { section: "Organization & People", title: "User Assignments" },
  "job-codes": { section: "Organization & People", title: "Job Codes" },
  permissions: { section: "Organization & People", title: "Permissions" },
  scheduler: { section: "HR Operations", title: "Scheduler" },
  timesheets: { section: "HR Operations", title: "Timesheets" },
  leave: { section: "HR Operations", title: "Leave and Permissions" },
  payslips: { section: "HR Operations", title: "Payslips" },
  compliance: { section: "HR Operations", title: "Compliance Documents" },
  performance: { section: "HR Operations", title: "Performance Review" },
  goals: { section: "HR Operations", title: "Goals Review" },
  "job-portal": { section: "HR Operations", title: "Job Portal" },
  onboarding: { section: "HR Operations", title: "Onboarding" },
  offboarding: { section: "HR Operations", title: "Offboarding" },
  reports: { section: "HR Operations", title: "HR Reports" },
  settings: { section: "HR Operations", title: "Settings" },
};

const SAMPLE_NAMES = ["Aarav Mehta", "Maya Patel", "Rohan Shah"];
const SAMPLE_EMPLOYEES = [
  { id: "employee-aarav", values: ["Aarav Mehta", "Engineering", "Software Engineer", "aarav.mehta@lernevo.example", "Active"] },
  { id: "employee-maya", values: ["Maya Patel", "People Operations", "HR Operations Specialist", "maya.patel@lernevo.example", "Active"] },
  { id: "employee-rahul", values: ["Rahul Sharma", "Finance", "Financial Analyst", "rahul.sharma@lernevo.example", "Active"] },
  { id: "employee-priya", values: ["Priya Nair", "Marketing", "Marketing Manager", "priya.nair@lernevo.example", "Active"] },
];
const EMPLOYEE_COLUMNS = ["Employee Name", "Department", "Designation", "Email", "Employment Status"];
const createOrganizationData = (orgName) => Object.fromEntries(HR_MODULES.map((module, index) => [
  module.id,
  [
    { id: `${index}-1`, values: [SAMPLE_NAMES[index % SAMPLE_NAMES.length], ["Standard shift", "Week 1", "Annual leave", "Nov 2026", "Employment agreement", "Q4 2026", "Improve onboarding", "Frontend Engineer", "Joining documents", "Exit checklist", "Monthly headcount", "Approval workflow"][index], ["Active", "Submitted", "Approved", "₹84,500", "Current", "4.5 / 5", "60%", "Open", "In progress", "In progress", "Dec 2026", "Enabled"][index]] },
  ],
]));

function loadOrganizationData() {
  try { return JSON.parse(localStorage.getItem("lv-organization-hr-data") || "{}"); }
  catch (error) { return {}; }
}

const EMPTY_FORM = {
  name: "",
  department: "",
  industry: "",
  country: "",
  website: "",
  status: "Active",
};

const organizationIdFor = (organization) => organization.id || `org-${organization.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

// Existing HR pages use localStorage directly. Namespace their keys while the
// organization workspace is mounted so each company gets its own saved module data.
const ORGANIZATION_STORAGE_BRIDGE = Symbol.for("lernevo.organizationStorageBridge");
let storageMethodsOriginal = null;
let storageMethodsWrapped = null;
const unscopedStorageKeys = new Set(["lv-role", "lernevo_user", "user", "role", "lv-organizations", "lv-organization-hr-data"]);
function setOrganizationStorageScope(organizationName) {
  const storage = window.Storage?.prototype;
  if (!storage) return;
  let bridge = storage[ORGANIZATION_STORAGE_BRIDGE];
  if (!bridge) {
    const original = { getItem: storage.getItem, setItem: storage.setItem, removeItem: storage.removeItem };
    bridge = { original, wrapped: null, scope: null };
    bridge.wrapped = {
      getItem(key) {
        const name = String(key);
        const scopedKey = bridge.scope && !unscopedStorageKeys.has(name)
          ? `lv-organization-workspace:${encodeURIComponent(bridge.scope)}:${name}` : name;
        return original.getItem.call(this, scopedKey);
      },
      setItem(key, value) {
        const name = String(key);
        const scopedKey = bridge.scope && !unscopedStorageKeys.has(name)
          ? `lv-organization-workspace:${encodeURIComponent(bridge.scope)}:${name}` : name;
        return original.setItem.call(this, scopedKey, value);
      },
      removeItem(key) {
        const name = String(key);
        const scopedKey = bridge.scope && !unscopedStorageKeys.has(name)
          ? `lv-organization-workspace:${encodeURIComponent(bridge.scope)}:${name}` : name;
        return original.removeItem.call(this, scopedKey);
      },
    };
    Object.defineProperty(storage, ORGANIZATION_STORAGE_BRIDGE, { value: bridge, configurable: false });
  }
  bridge.scope = organizationName || null;
  storageMethodsOriginal = bridge.original;
  storageMethodsWrapped = bridge.wrapped;
  Object.assign(storage, bridge.wrapped);
}
function restoreStorageMethods() {
  if (!storageMethodsOriginal || !window.Storage?.prototype) return;
  const storage = window.Storage.prototype;
  const bridge = storage[ORGANIZATION_STORAGE_BRIDGE];
  if (bridge) bridge.scope = null;
  Object.keys(storageMethodsOriginal).forEach((method) => {
    if (storage[method] === storageMethodsWrapped?.[method]) storage[method] = storageMethodsOriginal[method];
  });
  storageMethodsOriginal = null;
  storageMethodsWrapped = null;
}

const persistedHookSetters = new Map();
const SKIP_PERSISTENCE = Symbol("skip-persistence");
const GLOBAL_APPEARANCE_ATTRIBUTES = ["data-lv-theme", "data-lv-scale", "data-lv-density", "data-lv-motion", "data-lv-lang", "lang"];

function captureGlobalAppearance() {
  const root = document.documentElement;
  const rootStyles = ["--lv-accent", "--lv-zoom"].reduce((styles, property) => {
    styles[property] = { value: root.style.getPropertyValue(property), priority: root.style.getPropertyPriority(property) };
    return styles;
  }, {});
  return {
    attributes: Object.fromEntries(GLOBAL_APPEARANCE_ATTRIBUTES.map((name) => [name, root.getAttribute(name)])),
    rootStyles,
    bodyZoom: document.body?.style.zoom || "",
    hadAppearanceStyle: Boolean(document.getElementById("lv-appearance-style")),
  };
}

function restoreGlobalAppearance(snapshot) {
  if (!snapshot) return;
  const root = document.documentElement;
  Object.entries(snapshot.attributes).forEach(([name, value]) => {
    if (value == null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  });
  Object.entries(snapshot.rootStyles).forEach(([property, { value, priority }]) => {
    if (value) root.style.setProperty(property, value, priority);
    else root.style.removeProperty(property);
  });
  if (document.body) document.body.style.zoom = snapshot.bodyZoom;
  if (!snapshot.hadAppearanceStyle) document.getElementById("lv-appearance-style")?.remove();
}

function encodeHookValue(value, seen = new WeakSet()) {
  if (value === undefined) return { __orgWorkspaceValue: "undefined" };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : { __orgWorkspaceValue: "number", value: String(value) };
  if (typeof value === "bigint") return { __orgWorkspaceValue: "bigint", value: String(value) };
  if (typeof value === "function" || typeof value === "symbol") return SKIP_PERSISTENCE;
  if (value instanceof Date) return { __orgWorkspaceValue: "date", value: value.toISOString() };
  if (value instanceof Set) {
    const items = [...value].map((item) => encodeHookValue(item, seen));
    return items.includes(SKIP_PERSISTENCE) ? SKIP_PERSISTENCE : { __orgWorkspaceValue: "set", value: items };
  }
  if (value instanceof Map) {
    const items = [...value.entries()].map(([key, item]) => [encodeHookValue(key, seen), encodeHookValue(item, seen)]);
    return items.some(([key, item]) => key === SKIP_PERSISTENCE || item === SKIP_PERSISTENCE) ? SKIP_PERSISTENCE : { __orgWorkspaceValue: "map", value: items };
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) return SKIP_PERSISTENCE;
  if (typeof value !== "object" || seen.has(value)) return SKIP_PERSISTENCE;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null && !Array.isArray(value)) return SKIP_PERSISTENCE;
  seen.add(value);
  const output = Array.isArray(value) ? value.map((item) => encodeHookValue(item, seen)) : Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, encodeHookValue(item, seen)])
  );
  seen.delete(value);
  if (Array.isArray(output) ? output.includes(SKIP_PERSISTENCE) : Object.values(output).includes(SKIP_PERSISTENCE)) return SKIP_PERSISTENCE;
  return output;
}

function decodeHookValue(value) {
  if (!value || typeof value !== "object") return value;
  if (value.__orgWorkspaceValue === "undefined") return undefined;
  if (value.__orgWorkspaceValue === "date") return new Date(value.value);
  if (value.__orgWorkspaceValue === "set") return new Set(value.value.map(decodeHookValue));
  if (value.__orgWorkspaceValue === "map") return new Map(value.value.map(([key, item]) => [decodeHookValue(key), decodeHookValue(item)]));
  if (value.__orgWorkspaceValue === "bigint") return window.BigInt(value.value);
  if (value.__orgWorkspaceValue === "number") return Number(value.value);
  if (Array.isArray(value)) return value.map(decodeHookValue);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeHookValue(item)]));
}

function moduleHookStorageKey(organizationName, moduleId, componentPath, hookIndex) {
  return `lv-organization-workspace:${encodeURIComponent(organizationName)}:module-state:v1:${encodeURIComponent(moduleId)}:${encodeURIComponent(componentPath)}:${hookIndex}`;
}

function readPersistedHookState(key) {
  try {
    const raw = storageMethodsOriginal
      ? storageMethodsOriginal.getItem.call(window.localStorage, key)
      : window.localStorage.getItem(key);
    if (raw == null) return { found: false };
    return { found: true, value: decodeHookValue(JSON.parse(raw)) };
  } catch (error) { return { found: false }; }
}

function writePersistedHookState(key, value) {
  try {
    const encoded = encodeHookValue(value);
    if (encoded === SKIP_PERSISTENCE) return;
    const serialized = JSON.stringify(encoded);
    if (storageMethodsOriginal) storageMethodsOriginal.setItem.call(window.localStorage, key, serialized);
    else window.localStorage.setItem(key, serialized);
  } catch (error) { /* Continue using component state if browser storage is unavailable. */ }
}

function persistElementTree(node, context, path = "root", index = 0) {
  if (Array.isArray(node)) return node.map((child, childIndex) => persistElementTree(child, context, path, childIndex));
  if (!React.isValidElement(node)) return node;
  const type = node.type;
  const typeName = typeof type === "function" ? (type.displayName || type.name || "Component") : "Element";
  const childPath = `${path}/${typeName}:${node.key == null ? index : node.key}`;
  if (typeof type === "function") {
    return React.createElement(PersistedModuleComponent, {
      key: childPath,
      ...context,
      component: type,
      componentProps: node.props,
      componentPath: childPath,
    });
  }
  if (type === React.Fragment) {
    return React.cloneElement(node, undefined, persistElementTree(node.props.children, context, childPath));
  }
  if (!node.props || node.props.children === undefined) return node;
  return React.cloneElement(node, undefined, persistElementTree(node.props.children, context, childPath));
}

function PersistedModuleComponent({ organizationName, moduleId, component: Component, componentProps = {}, componentPath = "module", persistState = true }) {
  const cachePrefix = `${organizationName}:${moduleId}:${componentPath}:`;
  useEffect(() => () => {
    for (const key of persistedHookSetters.keys()) if (key.startsWith(cachePrefix)) persistedHookSetters.delete(key);
  }, [cachePrefix]);

  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  const dispatcher = internals?.H;
  if (!persistState || !dispatcher?.useState) {
    const output = Component(componentProps);
    return persistElementTree(output, { organizationName, moduleId, persistState }, componentPath);
  }

  let hookIndex = 0;
  const persistedDispatcher = Object.create(dispatcher);
  persistedDispatcher.useState = (initialValue) => {
    const index = hookIndex++;
    const storageKey = moduleHookStorageKey(organizationName, moduleId, componentPath, index);
    const restored = readPersistedHookState(storageKey);
    const [value, dispatch] = dispatcher.useState.call(dispatcher, restored.found ? restored.value : initialValue);
    const setterKey = `${organizationName}:${moduleId}:${componentPath}:${index}`;
    let binding = persistedHookSetters.get(setterKey);
    if (!binding) {
      binding = { dispatch, value, storageKey, setter: null };
      binding.setter = (nextValue) => {
        const next = typeof nextValue === "function" ? nextValue(binding.value) : nextValue;
        binding.value = next;
        writePersistedHookState(binding.storageKey, next);
        binding.dispatch(typeof next === "function" ? () => next : next);
      };
      persistedHookSetters.set(setterKey, binding);
    }
    binding.dispatch = dispatch;
    binding.value = value;
    binding.storageKey = storageKey;
    return [value, binding.setter];
  };

  let output;
  internals.H = persistedDispatcher;
  try { output = Component(componentProps); }
  finally { internals.H = dispatcher; }
  return persistElementTree(output, { organizationName, moduleId, persistState }, componentPath);
}

export default function Organizations() {
  const { setActiveOrganization: setPermissionOrganization, hasPermission } = usePermissionSystem();
  const [organizations, setOrganizations] = useOrganizations();
  const [assignments, setAssignments] = useAssignments();
  const [users] = useUsers();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [statusOpen, setStatusOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [activeOrganization, setActiveOrganization] = useState(null);
  const [visitedOrganizations, setVisitedOrganizations] = useState([]);
  const [activeModule, setActiveModule] = useState("employees");
  const [organizationData, setOrganizationData] = useState(loadOrganizationData);
  const [recordDraft, setRecordDraft] = useState("");
  const [employeeDraft, setEmployeeDraft] = useState({ name: "", department: "", designation: "", email: "", status: "Active" });
  const allAssignmentsRef = useRef(null);
  const globalAppearanceRef = useRef(null);
  setOrganizationStorageScope(activeOrganization ? organizationIdFor(activeOrganization) : null);
  useEffect(() => {
    setOrganizationStorageScope(activeOrganization ? organizationIdFor(activeOrganization) : null);
    return () => {
      setOrganizationStorageScope(null);
      if (allAssignmentsRef.current) setAssignments(allAssignmentsRef.current);
      restoreGlobalAppearance(globalAppearanceRef.current);
      restoreStorageMethods();
    };
  }, []);

  // modal: { mode: "add" | "edit" | "view" | "delete", org?: original org being edited/viewed/deleted }
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    if (organizations.some((organization) => !organization.id)) {
      setOrganizations((current) => current.map((organization) => ({ ...organization, id: organizationIdFor(organization) })));
    }
  }, [organizations, setOrganizations]);

  const filtered = organizations.filter((org) => {
    const matchesQuery = org.name.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "All" || org.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const openAdd = () => {
    if (!hasPermission("organizations.create")) return;
    setForm(EMPTY_FORM);
    setModal({ mode: "add" });
  };

  const openEdit = (org) => {
    if (!hasPermission("organizations.update")) return;
    setForm({ ...org, id: organizationIdFor(org) });
    setModal({ mode: "edit", org });
  };

  const openView = (org) => {
    setModal({ mode: "view", org });
  };

  const openWorkspace = (org) => {
    const organization = { ...org, id: organizationIdFor(org) };
    if (!activeOrganization && allAssignmentsRef.current == null) {
      allAssignmentsRef.current = assignments;
      globalAppearanceRef.current = captureGlobalAppearance();
    }
    setOrganizationStorageScope(organization.id);
    if (allAssignmentsRef.current) setAssignments(allAssignmentsRef.current.filter((assignment) => assignment.organization === organization.name));
    setActiveOrganization(organization);
    setPermissionOrganization(organization);
    setVisitedOrganizations((visited) => visited.some((item) => organizationIdFor(item) === organization.id) ? visited : [...visited, organization]);
    setActiveModule("employees");
    setOrganizationData((current) => {
      const orgData = current[organization.id] || current[organization.name] || {};
      const employees = orgData.employees || [];
      const normalizedEmployees = [
        ...SAMPLE_EMPLOYEES,
        ...employees.filter((employee) => !SAMPLE_EMPLOYEES.some((sample) => sample.values[0] === employee.values?.[0]))
          .map((employee) => ({ ...employee, values: [employee.values?.[0] || "New employee", employee.values?.[1] || "People Operations", employee.values?.[2] || "Team member", employee.values?.[3] || "", employee.values?.[4] || "Active"] })),
      ];
      const next = {
        ...current,
        [organization.id]: {
          ...createOrganizationData(org.name),
          ...orgData,
          employees: normalizedEmployees,
        },
      };
      try { localStorage.setItem("lv-organization-hr-data", JSON.stringify(next)); } catch (error) { /* keep the current session data */ }
      return next;
    });
  };

  const closeWorkspace = () => {
    restoreGlobalAppearance(globalAppearanceRef.current);
    globalAppearanceRef.current = null;
    setOrganizationStorageScope(null);
    if (allAssignmentsRef.current) setAssignments(allAssignmentsRef.current);
    allAssignmentsRef.current = null;
    setActiveOrganization(null);
    if (organizations[0]) setPermissionOrganization(organizations[0]);
  };

  const renderWorkspaceModule = (moduleId, org) => {
    const modulePermission = {
      employees: "organizations.employees.view", users: "users.view", assignments: "user_assignments.view", "job-codes": "job_codes.view", permissions: "permissions.view",
      leave: "leave.view", payslips: "payslips.view", compliance: "compliance_documents.view", performance: "performance.view",
      goals: "goals.view", "job-portal": "job_portal.view", onboarding: "onboarding.view", offboarding: "offboarding.view", reports: "hr_reports.view", settings: "settings.view",
    }[moduleId];
    const timekeepingPermission = moduleId === "timesheets" ? "timesheets.view" : moduleId === "scheduler" ? "scheduler.view" : null;
    if ((modulePermission && !hasPermission(modulePermission)) || (timekeepingPermission && !hasPermission(timekeepingPermission))) {
      return <div className="orgs-workspace-empty" role="status">You do not have permission to view this module.</div>;
    }
    if (moduleId === "employees") {
      const rows = (organizationData[organizationIdFor(org)] || organizationData[org.name])?.employees || [];
      return <>
        <div className="orgs-module-header"><div><h2>Employees</h2><p>Employee directory · {org.name}</p></div>{activeOrganization?.name === org.name && hasPermission("organizations.employees.create") && <button className="orgs-add-btn" onClick={() => setModal({ mode: "record" })}><Plus size={16} /> Add Employee</button>}</div>
        <div className="orgs-module-stats"><article><span>{rows.length}</span><small>Employees</small></article><article><span>{org.status}</span><small>Organization status</small></article><article><span>Sample data</span><small>Workspace source</small></article></div>
        <div className="orgs-table-wrap"><table className="orgs-table orgs-data-table orgs-employee-table"><thead><tr>{EMPLOYEE_COLUMNS.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}>{EMPLOYEE_COLUMNS.map((column, index) => <td key={column}>{row.values[index] || "—"}</td>)}</tr>)}</tbody></table></div>
      </>;
    }
    const Components = {
      users: UserCreation,
      assignments: UserAssignments,
      "job-codes": JobCode,
      permissions: Permissions,
      leave: Leavepermission,
      payslips: Payslip,
      compliance: Document,
      performance: Performance,
      goals: GoalsReview,
      "job-portal": Jobportal,
      onboarding: Onboarding,
      offboarding: Offboarding,
      reports: Hrreport,
      settings: OrganizationSettings,
    };
    const ModuleComponent = Components[moduleId];
    const componentProps = moduleId === "users"
      ? { organizationFilter: org.name, organizationId: organizationIdFor(org) }
      : moduleId === "assignments"
        ? {
          organizationFilter: org.name,
          organizationId: organizationIdFor(org),
          embedded: true,
          onAssignmentsChange: (scopedAssignments) => {
            const allAssignments = allAssignmentsRef.current || assignments;
            allAssignmentsRef.current = [
              ...allAssignments.filter((assignment) => assignment.organization !== org.name),
              ...scopedAssignments,
            ];
          },
        }
        : moduleId === "job-codes"
          ? { organizationFilter: org.name, organizationId: organizationIdFor(org), embedded: true }
          : moduleId === "permissions"
            ? {
              organization: org,
              people: [
                ...((organizationData[organizationIdFor(org)] || organizationData[org.name])?.employees || []).map((employee) => ({
                  id: `${organizationIdFor(org)}:${employee.id}`,
                  name: employee.values?.[0] || "Employee",
                  email: employee.values?.[3] || "",
                  employeeId: employee.id,
                  organizationId: organizationIdFor(org),
                  organizationName: org.name,
                })),
                ...assignments.filter((assignment) => assignment.organization === org.name).map((assignment) => ({
                  id: `${organizationIdFor(org)}:assignment:${assignment.id}`,
                  name: assignment.userName,
                  email: assignment.email || "",
                  employeeId: `ASG-${assignment.id}`,
                  organizationId: organizationIdFor(org),
                  organizationName: org.name,
                })),
                ...users.filter((user) => user.organization === org.name).map((user) => ({
                  id: `${organizationIdFor(org)}:user:${user.id}`,
                  name: user.name,
                  email: user.email || "",
                  employeeId: user.code || `USR-${user.id}`,
                  organizationId: organizationIdFor(org),
                  organizationName: org.name,
                })),
              ],
            }
          : {};
    return ModuleComponent ? <PersistedModuleComponent key={`${organizationIdFor(org)}:${moduleId}`} organizationName={organizationIdFor(org)} moduleId={moduleId} component={ModuleComponent} componentProps={componentProps} persistState={moduleId !== "settings"} /> : null;
  };

  const selectSidebarModule = (label) => {
    if (!activeOrganization) return false;
    if (label === "Organizations") {
      closeWorkspace();
      return true;
    }
    const moduleByLabel = {
      Users: "users",
      "User Assignments": "assignments",
      "Job Codes": "job-codes",
      Permissions: "permissions",
      Scheduler: "scheduler",
      Timesheets: "timesheets",
      "Leave and Permissions": "leave",
      Payslips: "payslips",
      "Compliance Documents": "compliance",
      "Performance Review": "performance",
      "Goals Review": "goals",
      "Job Portal": "job-portal",
      Onboarding: "onboarding",
      Offboarding: "offboarding",
      "HR Reports": "reports",
      Settings: "settings",
    };
    const moduleId = moduleByLabel[label];
    if (!moduleId) return false;
    const modulePermission = {
      users: "users.view", assignments: "user_assignments.view", "job-codes": "job_codes.view", permissions: "permissions.view", scheduler: "scheduler.view", timesheets: "timesheets.view",
      leave: "leave.view", payslips: "payslips.view", compliance: "compliance_documents.view", performance: "performance.view", goals: "goals.view",
      "job-portal": "job_portal.view", onboarding: "onboarding.view", offboarding: "offboarding.view", reports: "hr_reports.view", settings: "settings.view",
    }[moduleId];
    if (modulePermission && !hasPermission(modulePermission)) return true;
    setActiveModule(moduleId);
    return true;
  };

  const renderTimesheet = (org) => {
    const employees = ((organizationData[organizationIdFor(org)] || organizationData[org.name])?.employees || []).map((employee, index) => ({ id: index + 1, name: employee.values[0], role: employee.values[2], dept: employee.values[1], team: employee.values[1].toLowerCase().replace(/\W+/g, "-"), rule: "general", leaves: [] }));
    const departments = [...new Set(employees.map((employee) => employee.dept))];
    const config = {
      labels: { employees: "Employees", departments: "Departments", teams: "Teams" },
      tasks: ["Project work", "Meetings", "Operations", "Training", "Support"],
      shifts: { general: { name: "General shift", workDays: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", brk: 1, tz: "Asia/Kolkata", desc: "Mon–Fri" } },
      teams: departments.map((department) => ({ id: department.toLowerCase().replace(/\W+/g, "-"), name: `${department} Team`, lead: employees.find((employee) => employee.dept === department)?.id })),
      employees,
    };
    return <PersistedModuleComponent key={`${organizationIdFor(org)}:timekeeping:${activeModule}`} organizationName={organizationIdFor(org)} moduleId="timekeeping" component={Timesheet} componentProps={{ tab: activeModule === "timesheets" ? "timesheet" : "scheduler", role: "superadmin", config, organizationId: organizationIdFor(org) }} />;
  };

  const activeModuleConfig = activeModule === "employees"
    ? { id: "employees", label: "Employees", icon: Users, columns: EMPLOYEE_COLUMNS }
    : HR_MODULES.find((module) => module.id === activeModule);
  const addWorkspaceRecord = (event) => {
    event.preventDefault();
    const addingEmployee = activeModule === "employees";
    if (addingEmployee ? !hasPermission("organizations.employees.create") : !hasPermission("organizations.records.manage")) return;
    if ((!addingEmployee && !recordDraft.trim()) || (addingEmployee && !employeeDraft.name.trim()) || !activeOrganization) return;
    const organizationId = organizationIdFor(activeOrganization);
    const scopedData = organizationData[organizationId] || organizationData[activeOrganization.name] || {};
    const next = {
      ...organizationData,
      [organizationId]: {
        ...scopedData,
        [activeModule]: [...(scopedData[activeModule] || []), {
          id: `${activeModule}-${Date.now()}`,
          values: activeModule === "employees"
            ? [employeeDraft.name.trim(), employeeDraft.department.trim(), employeeDraft.designation.trim(), employeeDraft.email.trim(), employeeDraft.status]
            : [recordDraft.trim(), activeModuleConfig.columns[1] === "Department" ? "People Operations" : "New record", "Active"],
        }],
      },
    };
    setOrganizationData(next);
    try { localStorage.setItem("lv-organization-hr-data", JSON.stringify(next)); } catch (error) { /* keep the current session data */ }
    setRecordDraft("");
    setEmployeeDraft({ name: "", department: "", designation: "", email: "", status: "Active" });
    setModal(null);
  };

  const openDelete = (org) => {
    if (!hasPermission("organizations.delete")) return;
    setModal({ mode: "delete", org });
  };

  const closeModal = () => {
    setModal(null);
    setForm(EMPTY_FORM);
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    if (modal?.mode === "add" && !hasPermission("organizations.create")) return;
    if (modal?.mode === "edit" && !hasPermission("organizations.update")) return;
    if (!form.name.trim() || !form.department.trim()) return;

    if (modal.mode === "add") {
      setOrganizations((prev) => [...prev, { ...form, id: organizationIdFor(form) }]);
    } else if (modal.mode === "edit") {
      setOrganizations((prev) =>
        prev.map((o) => (o.name === modal.org.name ? { ...form } : o))
      );
      // keep user assignments linked if the organization is renamed
      if (modal.org.name !== form.name) {
        setAssignments((prev) =>
          prev.map((a) => (a.organization === modal.org.name ? { ...a, organization: form.name } : a))
        );
        setOrganizationData((current) => {
          const id = organizationIdFor(modal.org);
          const existing = current[id] || current[modal.org.name];
          if (!existing) return current;
          const next = { ...current, [id]: existing };
          delete next[modal.org.name];
          localStorage.setItem("lv-organization-hr-data", JSON.stringify(next));
          return next;
        });
      }
      if (selected === modal.org.name && modal.org.name !== form.name) {
        setSelected(form.name);
      }
      if (modal.org.name !== form.name) {
        setVisitedOrganizations((visited) => visited.map((org) => org.name === modal.org.name ? { ...form } : org));
      }
    }
    closeModal();
  };

  const handleConfirmDelete = () => {
    if (!hasPermission("organizations.delete")) return;
    setOrganizations((prev) => prev.filter((o) => o.name !== modal.org.name));
    if (selected === modal.org.name) setSelected(null);
    setVisitedOrganizations((visited) => visited.filter((org) => org.name !== modal.org.name));
    setOrganizationData((current) => {
      const next = { ...current };
      delete next[organizationIdFor(modal.org)];
      delete next[modal.org.name];
      localStorage.setItem("lv-organization-hr-data", JSON.stringify(next));
      return next;
    });
    closeModal();
  };

  const isFormMode = modal && (modal.mode === "add" || modal.mode === "edit");

  // When inside a workspace, the Topbar shows the module + company name.
  const workspaceTitle = activeOrganization ? WORKSPACE_TITLES[activeModule] : null;

  return (
      <div className="orgs-shell">
      <Sidebar onModuleSelect={activeOrganization ? selectSidebarModule : undefined} activeOrganization={activeOrganization} />
      <div className="orgs-shell-main">
        <Topbar
          sectionOverride={workspaceTitle?.section}
          titleOverride={workspaceTitle?.title}
          organizationName={activeOrganization?.name}
        />
        <div className="orgs-page">
          {!activeOrganization && <>
          <div className="orgs-header">
            <div className="orgs-header-left">
              <div className="orgs-icon-box">
                <Building2 />
              </div>
              <div>
                <div className="orgs-title">Organizations</div>
                <div className="orgs-subtitle">Manage organizations across the platform.</div>
              </div>
            </div>
            {hasPermission("organizations.create") && <button className="orgs-add-btn" onClick={openAdd}>
              <Plus size={16} />
              Add Organization
            </button>}
          </div>

          <div className="orgs-toolbar">
            <div className="orgs-search">
              <Search />
              <input
                type="text"
                placeholder="Search organizations..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="orgs-status-filter">
              <span className="orgs-status-label">Status:</span>
              <div className="orgs-status-select">
                <button
                  className="orgs-status-btn"
                  onClick={() => setStatusOpen((v) => !v)}
                >
                  {statusFilter}
                  <ChevronDown size={14} />
                </button>
                {statusOpen && (
                  <div className="orgs-status-menu">
                    {STATUS_OPTIONS.map((s) => (
                      <div
                        key={s}
                        className="orgs-status-option"
                        onClick={() => {
                          setStatusFilter(s);
                          setStatusOpen(false);
                        }}
                      >
                        {s}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="orgs-table-wrap">
            <table className="orgs-table">
              <thead>
                <tr>
                  <th className="orgs-checkbox-col"></th>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Industry</th>
                  <th>Country</th>
                  <th>Website</th>
                  <th>Status</th>
                  <th className="orgs-actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="orgs-empty-row">
                      No organizations found.
                    </td>
                  </tr>
                )}
                {filtered.map((org) => (
                  <tr key={org.name}>
                    <td className="orgs-checkbox-col">
                      <button
                        className={`orgs-radio ${selected === org.name ? "orgs-radio-checked" : ""}`}
                        onClick={() =>
                          setSelected(selected === org.name ? null : org.name)
                        }
                      />
                    </td>
                    <td className="orgs-name-cell"><button className="orgs-org-open" onClick={() => openWorkspace(org)}>{org.name}</button></td>
                    <td className="orgs-dim-cell">{org.department}</td>
                    <td className="orgs-dim-cell">{org.industry}</td>
                    <td className="orgs-dim-cell">{org.country}</td>
                    <td>
                      <a
                        className="orgs-link-cell"
                        href={org.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {org.website}
                      </a>
                    </td>
                    <td>
                      <span
                        className={`orgs-status-badge ${
                          org.status === "Active" ? "orgs-status-active" : "orgs-status-inactive"
                        }`}
                      >
                        {org.status}
                      </span>
                    </td>
                    <td className="orgs-actions-col">
                      {hasPermission("organizations.update") && <button
                        className="orgs-icon-btn"
                        title="View"
                        onClick={(event) => { event.stopPropagation(); openView(org); }}
                      >
                        <Eye size={15} />
                      </button>}
                      {hasPermission("organizations.delete") && <button
                        className="orgs-icon-btn"
                        title="Edit"
                        onClick={() => openEdit(org)}
                      >
                        <Pencil size={15} />
                      </button>}
                      <button
                        className="orgs-icon-btn orgs-icon-btn-danger"
                        title="Delete"
                        onClick={() => openDelete(org)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="orgs-footer">
            <div className="orgs-showing">
              Showing <strong>{filtered.length === 0 ? 0 : 1}–{filtered.length}</strong> of{" "}
              <strong>{organizations.length}</strong>
            </div>
            <div className="orgs-pagination">
              <button className="orgs-page-btn" disabled>
                <ChevronLeft size={14} />
                Prev
              </button>
              <span className="orgs-page-label">Page 1 / 1</span>
              <button className="orgs-page-btn" disabled>
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
          </>}
          <div className="orgs-workspace-cache">
            {visitedOrganizations.map((org) => (
              <section key={org.name} className={`orgs-workspace ${activeOrganization?.name === org.name ? "is-active" : "is-cached"}`}>
                {activeOrganization?.name === org.name && <>
                <div className="orgs-workspace-topline">
                  <button className="orgs-back-btn" onClick={closeWorkspace}><ArrowLeft size={16} /> All organizations</button>
                </div>
                <div className="orgs-workspace-layout">
                  <div className="orgs-module-content orgs-native-module-content">
                    {activeModule === "scheduler" || activeModule === "timesheets"
                      ? renderTimesheet(org)
                      : <div className="orgs-module-panel is-active" data-module={activeModule}>{renderWorkspaceModule(activeModule, org)}</div>}
                  </div>
                </div>
                </>}
              </section>
            ))}
          </div>
        </div>
      </div>

      {/* Add / Edit modal */}
      {isFormMode && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">
                {modal.mode === "add" ? "Add Organization" : "Edit Organization"}
              </div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <label className="orgs-field">
                <span>Name</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => handleFormChange("name", e.target.value)}
                  placeholder="Organization name"
                  autoFocus
                />
              </label>

              <label className="orgs-field">
                <span>Department</span>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => handleFormChange("department", e.target.value)}
                  placeholder="e.g. Engineering"
                />
              </label>

              <label className="orgs-field">
                <span>Industry</span>
                <input
                  type="text"
                  value={form.industry}
                  onChange={(e) => handleFormChange("industry", e.target.value)}
                  placeholder="e.g. Technology"
                />
              </label>

              <label className="orgs-field">
                <span>Country</span>
                <input
                  type="text"
                  value={form.country}
                  onChange={(e) => handleFormChange("country", e.target.value)}
                  placeholder="e.g. United States"
                />
              </label>

              <label className="orgs-field">
                <span>Website</span>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => handleFormChange("website", e.target.value)}
                  placeholder="https://example.com"
                />
              </label>

              <label className="orgs-field">
                <span>Status</span>
                <select disabled={!hasPermission("organizations.status.change")}
                  value={form.status}
                  onChange={(e) => handleFormChange("status", e.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button
                className="orgs-btn-primary"
                onClick={handleSave}
                disabled={!form.name.trim() || !form.department.trim() || (modal.mode === "add" ? !hasPermission("organizations.create") : !hasPermission("organizations.update"))}
              >
                {modal.mode === "add" ? "Add Organization" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal?.mode === "record" && (
        <div className="orgs-modal-overlay" onClick={() => setModal(null)}>
          <form className="orgs-modal" onClick={(event) => event.stopPropagation()} onSubmit={addWorkspaceRecord}>
            <div className="orgs-modal-header"><div className="orgs-modal-title">Add to {activeModuleConfig.label}</div><button type="button" className="orgs-modal-close" onClick={() => setModal(null)}><X size={18} /></button></div>
            <div className="orgs-modal-body">
              {activeModule === "employees" ? <>
                <label className="orgs-field"><span>Employee Name</span><input autoFocus value={employeeDraft.name} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Full name" /></label>
                <label className="orgs-field"><span>Department</span><input value={employeeDraft.department} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, department: event.target.value }))} placeholder="Department" /></label>
                <label className="orgs-field"><span>Designation</span><input value={employeeDraft.designation} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, designation: event.target.value }))} placeholder="Job title" /></label>
                <label className="orgs-field"><span>Email</span><input type="email" value={employeeDraft.email} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, email: event.target.value }))} placeholder="name@company.com" /></label>
                <label className="orgs-field"><span>Employment Status</span><select value={employeeDraft.status} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, status: event.target.value }))}><option>Active</option><option>On leave</option><option>Inactive</option></select></label>
              </> : <label className="orgs-field"><span>{activeModuleConfig.columns[0]}</span><input autoFocus value={recordDraft} onChange={(event) => setRecordDraft(event.target.value)} placeholder={`Enter ${activeModuleConfig.columns[0].toLowerCase()}`} /></label>}
            </div>
            <div className="orgs-modal-footer"><button type="button" className="orgs-btn-secondary" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="orgs-btn-primary" disabled={activeModule === "employees" ? !hasPermission("organizations.employees.create") || !employeeDraft.name.trim() || !employeeDraft.department.trim() : !hasPermission("organizations.records.manage") || !recordDraft.trim()}>Add {activeModule === "employees" ? "employee" : "record"}</button></div>
          </form>
        </div>
      )}

      {/* View modal */}
      {modal && modal.mode === "view" && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">Organization Details</div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <div className="orgs-view-row">
                <span className="orgs-view-label">Name</span>
                <span className="orgs-view-value">{modal.org.name}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Department</span>
                <span className="orgs-view-value">{modal.org.department}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Industry</span>
                <span className="orgs-view-value">{modal.org.industry}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Country</span>
                <span className="orgs-view-value">{modal.org.country}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Website</span>
                <a
                  className="orgs-view-value orgs-link-cell"
                  href={modal.org.website}
                  target="_blank"
                  rel="noreferrer"
                >
                  {modal.org.website}
                </a>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Status</span>
                <span
                  className={`orgs-status-badge ${
                    modal.org.status === "Active" ? "orgs-status-active" : "orgs-status-inactive"
                  }`}
                >
                  {modal.org.status}
                </span>
              </div>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Close
              </button>
              {hasPermission("organizations.update") && <button
                className="orgs-btn-primary"
                onClick={() => openEdit(modal.org)}
              >
                Edit
              </button>}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {modal && modal.mode === "delete" && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal orgs-modal-small" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">Delete Organization</div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <p className="orgs-confirm-text">
                Are you sure you want to delete <strong>{modal.org.name}</strong>? This
                action cannot be undone.
              </p>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button className="orgs-btn-danger" onClick={handleConfirmDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
