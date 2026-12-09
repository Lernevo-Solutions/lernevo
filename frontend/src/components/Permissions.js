import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Briefcase, CalendarDays, Clock3, Wallet, FileText, Brain,
  Target, UserRoundPlus, UserRoundMinus, Pencil, Trash2, X, ShieldCheck,
  ChevronRight, Plus, Check, Info, Undo2,
} from "lucide-react";
import "./Permissions.css";

const PEOPLE = ["Kumar", "Ravi", "Priya", "Surya", "Arun"];
const EMPLOYEES = ["Navin", "Priya", "Arun", "Kumar", "Ravi", "Surya"];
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
  { id: "demo-log-1", timestamp: "2026-12-09T09:15:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Kumar", module: "Timesheet", resource: "Navin's Timesheet", accessTypes: ["view", "edit"], fields: ["Working Hours"], expiry: "2026-12-31" },
  { id: "demo-log-2", timestamp: "2026-12-08T14:40:00.000Z", action: "Updated", performedBy: "thangajanani", user: "Ravi", module: "Payslip", resource: "All Payslips", accessTypes: ["view", "edit"], fields: [], expiry: null },
  { id: "demo-log-3", timestamp: "2026-12-07T11:20:00.000Z", action: "Revoked", performedBy: "thangajanani", user: "Priya", module: "Scheduler", resource: "Arun's Schedule", accessTypes: ["edit"], fields: [], expiry: null },
  { id: "demo-log-4", timestamp: "2026-12-06T16:05:00.000Z", action: "Restored", performedBy: "thangajanani", user: "Surya", module: "Timesheet", resource: "All Employees", accessTypes: ["view"], fields: ["All Columns"], expiry: null },
  { id: "demo-log-5", timestamp: "2026-12-05T10:30:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Arun", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], fields: [], expiry: "2026-12-20" },
  { id: "demo-log-6", timestamp: "2026-12-04T13:10:00.000Z", action: "Updated", performedBy: "thangajanani", user: "Kumar", module: "Payslip", resource: "Priya's Payslip", accessTypes: ["view"], fields: [], expiry: null },
  { id: "demo-log-7", timestamp: "2026-12-03T08:50:00.000Z", action: "Revoked", performedBy: "thangajanani", user: "Ravi", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], fields: [], expiry: null },
  { id: "demo-log-8", timestamp: "2026-12-02T17:25:00.000Z", action: "Restored", performedBy: "thangajanani", user: "Priya", module: "Payslip", resource: "Priya's Payslip", accessTypes: ["view"], fields: [], expiry: null },
];
// TEMP DEMO DATA, remove before connecting the API
const DEMO_EXTRA_RULES = [
  { id: "demo-rule-1", user: "Kumar", module: "Timesheet", accessTypes: ["edit"], employeeScope: "specific employee", employee: "Navin", timesheet: "", fieldMode: "specific", fields: ["Working Hours"], applyTo: "only this employee", group: "", expiry: "2026-12-31" },
  { id: "demo-rule-2", user: "Ravi", module: "Payslip", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: "2026-12-02" },
  { id: "demo-rule-3", user: "Priya", module: "Scheduler", accessTypes: ["edit"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null },
  { id: "demo-rule-4", user: "Arun", module: "Timesheet", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null },
];
const ROLE_PRESETS = { Viewer: ["view"], Editor: ["view", "edit"], Manager: ["view", "edit", "delete"], Custom: [] };
const MODULE_CONFIG = [
  { key: "Organization & People", title: "Organization & People Permissions", subtitle: "Manage access to organizations, users and roles", resourceNoun: "Organization", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: Building2, description: "Manage access to organizations, users and roles" },
  { key: "Timesheet", title: "Timesheet Permissions", subtitle: "Set granular access for timesheet data", resourceNoun: "Timesheet", hasFields: true, fields: ["Working Hours", "Break Hours", "Remarks", "Status", "Date", "Overtime"], columns: ["User", "Resource", "Field / Column", "Access Type", "Actions"], employee: "Navin", Icon: CalendarDays, description: "Control who can view, edit or manage timesheets" },
  { key: "Payslip", title: "Payslip Permissions", subtitle: "Manage access to payslip data", resourceNoun: "Payslip", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Priya", Icon: Wallet, description: "Manage payslip access and actions" },
  { key: "Scheduler", title: "Scheduler Permissions", subtitle: "Manage access to schedules", resourceNoun: "Schedule", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Arun", Icon: Clock3, description: "Control schedule access and modifications" },
  { key: "Leave & Permissions", title: "Leave & Permissions Permissions", subtitle: "Manage access to leave and permissions", resourceNoun: "Leave Request", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: CalendarDays, description: "Manage leave and permission settings" },
  { key: "Complaints Document", title: "Complaints Document Permissions", subtitle: "Manage access to complaints and documents", resourceNoun: "Document", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: FileText, description: "Access to complaints and documents" },
  { key: "Performance Review", title: "Performance Review Permissions", subtitle: "Manage performance review access", resourceNoun: "Performance Review", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: Brain, description: "Manage performance review access" },
  { key: "Goals Review", title: "Goals Review Permissions", subtitle: "Manage goals review access", resourceNoun: "Goal", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: Target, description: "Control goals review permissions" },
  { key: "Job Portal", title: "Job Portal Permissions", subtitle: "Manage job portal access", resourceNoun: "Job Posting", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: Briefcase, description: "Manage job portal access" },
  { key: "Onboarding", title: "Onboarding Permissions", subtitle: "Manage onboarding access", resourceNoun: "Onboarding Record", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: UserRoundPlus, description: "Control onboarding access" },
  { key: "Offboarding", title: "Offboarding Permissions", subtitle: "Manage offboarding access", resourceNoun: "Offboarding Record", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: UserRoundMinus, description: "Manage offboarding access" },
];

const SAMPLE_DATA = {
  rules: {
    Timesheet: [
      { id: "ts-1", user: "Kumar", module: "Timesheet", accessTypes: ["view", "edit", "delete"], employeeScope: "specific timesheet", employee: "Navin", timesheet: "Navin's Timesheet", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ts-2", user: "Ravi", module: "Timesheet", accessTypes: ["edit"], employeeScope: "specific employee", employee: "Navin", timesheet: "", fieldMode: "specific", fields: ["Working Hours"], applyTo: "only this employee", group: "" },
      { id: "ts-3", user: "Priya", module: "Timesheet", accessTypes: ["view"], employeeScope: "specific employee", employee: "Navin", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ts-4", user: "Surya", module: "Timesheet", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
    Payslip: [
      { id: "ps-1", user: "Kumar", module: "Payslip", accessTypes: ["view"], employeeScope: "specific employee", employee: "Priya", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ps-2", user: "Ravi", module: "Payslip", accessTypes: ["edit"], employeeScope: "specific employee", employee: "Priya", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "ps-3", user: "Arun", module: "Payslip", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
    Scheduler: [
      { id: "sc-1", user: "Kumar", module: "Scheduler", accessTypes: ["edit"], employeeScope: "specific employee", employee: "Arun", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "sc-2", user: "Priya", module: "Scheduler", accessTypes: ["view"], employeeScope: "specific employee", employee: "Arun", timesheet: "", fieldMode: "all", fields: [], applyTo: "only this employee", group: "" },
      { id: "sc-3", user: "Ravi", module: "Scheduler", accessTypes: ["view"], employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "" },
    ],
  },
  selections: {
    Timesheet: { employee: "Navin" },
    Payslip: { employee: "Priya" },
    Scheduler: { employee: "Arun" },
  },
};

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

export default function Permissions() {
  const [selectedModule, setSelectedModule] = useState("Timesheet");
  const [rules, setRules] = useState(() => {
    if (!DEMO_SEED_ENABLED) return SAMPLE_DATA.rules;
    return DEMO_EXTRA_RULES.reduce((seeded, rule) => ({ ...seeded, [rule.module]: [...(seeded[rule.module] || []), rule] }), SAMPLE_DATA.rules);
  });
  const [selections, setSelections] = useState(() => Object.fromEntries(MODULE_CONFIG.map((config) => [config.key, { employee: SAMPLE_DATA.selections[config.key]?.employee || config.employee }])));
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [form, setForm] = useState(() => emptyForm("Timesheet"));
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [showAdvancedAccess, setShowAdvancedAccess] = useState(false);
  const [activeTab, setActiveTab] = useState("Modules");
  const [tableFilters, setTableFilters] = useState(() => Object.fromEntries(MODULE_CONFIG.map((item) => [item.key, { search: "", access: "All access", status: "All" }])));
  const [effectiveUser, setEffectiveUser] = useState("");
  const [conflictResolution, setConflictResolution] = useState("update");
  const [activityLog, setActivityLog] = useState(() => DEMO_SEED_ENABLED ? DEMO_ACTIVITY_LOG : []);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [toast, setToast] = useState(null);
  const addButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const userSelectRef = useRef(null);
  const removeButtonRef = useRef(null);
  const deleteReturnRef = useRef(null);
  const toastUndoRef = useRef(null);
  const previousModalOpen = useRef(false);
  const config = MODULE_CONFIG.find((item) => item.key === selectedModule);
  const modalConfig = MODULE_CONFIG.find((item) => item.key === form.module) || MODULE_CONFIG[4];
  const activeConflict = useMemo(() => {
    if (!modalOpen || !form.user) return null;
    return (rules[form.module] || []).find((rule) => rule.id !== editingRuleId && rule.user === form.user && rule.employeeScope === form.employeeScope && (form.employeeScope === "all" || rule.employee === form.employee) && (form.employeeScope !== "specific timesheet" || rule.timesheet === form.timesheet)) || null;
  }, [modalOpen, form, rules, editingRuleId]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const frame = requestAnimationFrame(() => userSelectRef.current?.focus());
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
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", onKeyDown); };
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
      user: rule.user, module: rule.module, resource: resourceFor(rule, ruleConfig),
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
    const nextRule = { ...form, id: updateRuleId || `rule-${Date.now()}`, module: form.module, expiry: form.expiry || null };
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

  const employeeFilteredRules = useMemo(() => {
    if (!config) return [];
    const employee = selections[selectedModule]?.employee || config.employee;
    return (rules[selectedModule] || []).filter((rule) => rule.employeeScope === "all" || rule.applyTo === "all employees" || rule.employee === employee);
  }, [config, rules, selectedModule, selections]);

  const currentFilters = tableFilters[selectedModule] || { search: "", access: "All access", status: "All" };
  const hasTableFilters = Boolean(currentFilters.search.trim() || currentFilters.access !== "All access" || currentFilters.status !== "All");
  const moduleRules = rules[selectedModule] || [];
  const visibleRules = employeeFilteredRules.filter((rule) => {
    const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString());
    return (!currentFilters.search.trim() || rule.user.toLowerCase().includes(currentFilters.search.trim().toLowerCase()))
      && (currentFilters.access === "All access" || rule.accessTypes.includes(currentFilters.access.toLowerCase()))
      && (currentFilters.status === "All" || (currentFilters.status === "Expired" ? isExpired : !isExpired));
  });

  function resourceFor(rule, currentConfig) {
    if (rule.employeeScope === "all") return currentConfig.key === "Timesheet" ? "All Employees" : `All ${currentConfig.resourceNoun}s`;
    if (rule.employeeScope === "specific timesheet" && rule.timesheet) return rule.timesheet;
    return `${rule.employee}'s ${currentConfig.resourceNoun}`;
  }

  function fieldsFor(rule, moduleConfig = null) {
    const currentConfig = moduleConfig || MODULE_CONFIG.find((item) => item.key === rule.module) || config;
    if (!currentConfig?.hasFields) return "-";
    if (rule.id === "ts-1") return "-";
    if (rule.fieldMode === "all") return "All Columns";
    return rule.fields.length ? rule.fields.join(", ") : "-";
  }

  function moduleRow(moduleConfig) {
    const Icon = moduleConfig.Icon;
    return <button type="button" key={moduleConfig.key} className={`perm-module-row${selectedModule === moduleConfig.key ? " perm-module-row-selected" : ""}`} onClick={() => { setSelectedModule(moduleConfig.key); setActiveTab("Modules"); }} aria-current={selectedModule === moduleConfig.key ? "page" : undefined}>
      <span className="perm-module-icon"><Icon size={18} strokeWidth={2.2}/></span><span className="perm-module-copy"><b>{moduleConfig.key}</b><small>{moduleConfig.description}</small></span><ChevronRight className="perm-module-chevron" size={18}/>
    </button>;
  }

  const specificTimesheet = form.employee ? [`${form.employee}'s Timesheet`, `${form.employee}'s Timesheet — Current period`] : [];
  const summaryResource = form.employeeScope === "all" ? `all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : form.employeeScope === "specific timesheet" ? (form.timesheet || `${form.employee || "Selected employee"}'s timesheet`) : (form.employee ? `${form.employee}'s ${modalConfig.resourceNoun.toLowerCase()}` : `selected ${modalConfig.resourceNoun.toLowerCase()}`);
  const summaryAccessTypes = orderedAccessTypes(form.accessTypes, form.module).map(titleCase).join(" + ") || "None selected";
  const summaryAccess = form.role !== "Custom" ? `${summaryAccessTypes} (${form.role})` : summaryAccessTypes;
  const summaryFields = form.fieldMode === "all" ? "All Columns" : (form.fields.join(", ") || "No fields selected");
  const summaryScope = form.applyTo === "custom group" ? `Custom Group${form.group ? ` · ${form.group}` : ""}` : titleCase(form.applyTo);
  const expiredForm = Boolean(form.expiry && form.expiry <= localDateString());
  const confirmation = expiredForm ? `${form.user || "This user's"} access to ${summaryResource} expired on ${formatDate(form.expiry)}.` : `${form.user || "The selected user"} will be able to ${form.accessTypes.length ? andList(orderedAccessTypes(form.accessTypes, form.module)) : "..."} ${form.employeeScope === "all" ? `all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : `only ${summaryResource}`}${modalConfig.hasFields && form.fieldMode === "specific" ? " for selected fields" : ""}.`;
  const canSave = Boolean(form.user && form.accessTypes.length && (form.employeeScope !== "specific employee" || form.employee) && (form.employeeScope !== "specific timesheet" || (form.employee && form.timesheet)) && (!modalConfig.hasFields || form.fieldMode !== "specific" || form.fields.length) && (form.applyTo !== "custom group" || form.group) && (!form.expiry || form.expiry >= localDateString()));
  const effectiveRules = effectiveUser ? MODULE_CONFIG.flatMap((moduleConfig) => (rules[moduleConfig.key] || []).filter((rule) => rule.user === effectiveUser).map((rule) => ({ rule, moduleConfig }))) : [];
  const effectiveModules = [...new Set(effectiveRules.map(({ rule }) => rule.module))];
  const effectiveView = <section className="perm-logs-view perm-effective-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Modules</button><button type="button" onClick={() => setActiveTab("Access Logs")}>Access Logs</button><button type="button" className="perm-tab-active" aria-current="page">Effective Access</button></nav></header><div className="perm-effective-body"><label className="perm-effective-user">Select User<select value={effectiveUser} onChange={(event) => setEffectiveUser(event.target.value)}><option value="">Select user</option>{PEOPLE.map((person) => <option key={person}>{person}</option>)}</select></label>{!effectiveUser ? <div className="perm-logs-empty">Select a user to see their access</div> : effectiveRules.length === 0 ? <div className="perm-logs-empty">{effectiveUser} has no access rules yet</div> : <><p className="perm-effective-summary">{effectiveUser} has {effectiveRules.length} access rules across {effectiveModules.length} modules.</p><div className="perm-log-table-wrap"><table className="perm-log-table perm-effective-table"><thead><tr><th>Module</th><th>Resource</th><th>Field / Column</th><th>Access</th><th>Expiry</th></tr></thead><tbody>{effectiveModules.map((moduleName) => <React.Fragment key={moduleName}><tr className="perm-effective-group"><th colSpan="5">{moduleName}</th></tr>{effectiveRules.filter(({ rule }) => rule.module === moduleName).map(({ rule, moduleConfig }) => { const expired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={expired ? "perm-row-expired" : ""}><td>{moduleName}</td><td>{resourceFor(rule, moduleConfig)}</td><td>{fieldsFor(rule, moduleConfig)}</td><td><div className="perm-access-chips">{accessChips(rule.accessTypes, rule.module)}</div></td><td>{formatDate(rule.expiry)}{expired && <span className="perm-effective-expired">Expired</span>}</td></tr>; })}</React.Fragment>)}</tbody></table></div></>}</div></section>;
  const logView = <section className="perm-logs-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Modules</button><button type="button" className="perm-tab-active" aria-current="page">Access Logs</button><button type="button" onClick={() => setActiveTab("Effective Access")}>Effective Access</button></nav></header><div className="perm-logs-body">{activityLog.length ? <div className="perm-log-table-wrap"><table className="perm-log-table"><thead><tr>{["Time", "Action", "User", "Module", "Resource", "Access", "Performed By"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{activityLog.map((entry) => <tr key={entry.id}><td>{logTime(entry.timestamp)}</td><td><span className={`perm-log-action perm-log-action-${entry.action.toLowerCase()}`}>{entry.action}</span></td><td>{entry.user}</td><td>{entry.module}</td><td>{entry.resource}</td><td><div className="perm-access-chips">{accessChips(entry.accessTypes, entry.module)}</div>{entry.expiry && <small className="perm-log-expiry">Expires {formatDate(entry.expiry)}</small>}</td><td><span className="perm-performed-by">{entry.performedBy}</span></td></tr>)}</tbody></table></div> : <div className="perm-logs-empty">No activity yet</div>}</div></section>;

  return <main className="perm-page">
    {activeTab === "Access Logs" ? logView : activeTab === "Effective Access" ? effectiveView : <div className="perm-workspace">
      <aside className="perm-left-column">
        <section className="perm-permissions-card" aria-label="Permissions modules">
          <header className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></header>
          <nav className="perm-tabs" aria-label="Permissions views">
            <button type="button" className={activeTab === "Modules" ? "perm-tab-active" : ""} onClick={() => setActiveTab("Modules")}>Modules</button>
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
            <label className="perm-toolbar-employee"><span>Select Employee</span><select value={selections[selectedModule]?.employee || config.employee} onChange={(event) => setSelections((current) => ({ ...current, [selectedModule]: { ...current[selectedModule], employee: event.target.value } }))}>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select></label>
            <label className="perm-toolbar-access"><span>Access type</span><select value={currentFilters.access} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, access: event.target.value } }))}><option>All access</option>{[...ACCESS_TYPES.map((type) => ({ key: type, label: titleCase(type) })), ...advancedTypesFor(selectedModule)].map((type) => <option key={type.key} value={type.key}>{type.label}</option>)}</select></label>
            <label className="perm-toolbar-status"><span>Status</span><select value={currentFilters.status} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, status: event.target.value } }))}><option>All</option><option>Active</option><option>Expired</option></select></label>
            {hasTableFilters && <button type="button" className="perm-clear-filters" onClick={() => setTableFilters((current) => ({ ...current, [selectedModule]: { search: "", access: "All access", status: "All" } }))}>Clear filters</button>}
          </div>
          {hasTableFilters && <p className="perm-result-count">Showing {visibleRules.length} of {employeeFilteredRules.length} rules</p>}
          <div className="perm-table-wrap"><table className="perm-table"><thead><tr>{config.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>
            {visibleRules.map((rule) => { const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={isExpired ? "perm-row-expired" : ""}><td><span className={`perm-avatar perm-avatar-${PEOPLE.indexOf(rule.user) % 5}`}>{rule.user.charAt(0)}</span><b>{rule.user}</b></td><td>{resourceFor(rule, config)}{rule.id === "ts-1" && <small className="perm-resource-note">(All Columns)</small>}</td>{config.hasFields && <td>{fieldsFor(rule)}</td>}<td><div className="perm-access-chips">{orderedAccessTypes(rule.accessTypes, rule.module).map((type) => <span key={type} className={`perm-chip perm-chip-${ACCESS_TYPES.includes(type) ? type : "advanced"}`}>{titleCase(type)}</span>)}{isExpired && <span className="perm-expired-badge">Expired</span>}</div>{rule.expiry && <small className="perm-expiry-line">Expires {formatDate(rule.expiry)}</small>}</td><td><div className="perm-row-actions"><button type="button" aria-label={`Edit ${rule.user} access`} onClick={() => startEdit(rule)}><Pencil size={18}/></button><button type="button" className="perm-delete-action" aria-label={`Delete ${rule.user} access`} onClick={(event) => openDeleteDialog(event, rule)}><Trash2 size={18}/></button></div></td></tr>; })}
            {!visibleRules.length && <tr><td colSpan={config.columns.length} className="perm-no-rules">{moduleRules.length ? "No matching access rules" : "No access rules yet"}</td></tr>}
          </tbody></table></div>
          {config.key === "Timesheet" && <aside className="perm-note"><Info size={18}/><p><b>Note</b><span>Kumar can only edit Navin's Timesheet. &nbsp;Ravi can edit only the Working Hours column.</span></p></aside>}
        </>}
      </section>
    </div>}

    {modalOpen && <div className="perm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
      <section className="perm-modal" role="dialog" aria-modal="true" aria-labelledby="perm-modal-title" ref={dialogRef}>
        <header className="perm-modal-header"><span className="perm-modal-plus"><Plus size={25}/></span><div><h2 id="perm-modal-title">{editingRuleId ? "Edit Access" : "Add Access"}</h2><p>Grant specific permission for a module, resource and field</p></div><button type="button" className="perm-modal-close" aria-label="Close" onClick={closeModal}><X size={22}/></button></header>
        <div className={`perm-modal-grid${modalConfig.hasFields ? " perm-modal-has-fields" : " perm-modal-no-fields"}`}>
          <div className="perm-form-column">
            <label className="perm-field-label">Grant Access To<select ref={userSelectRef} value={form.user} onChange={(event) => changeForm("user", event.target.value)}><option value="">Select user</option>{PEOPLE.map((person) => <option key={person}>{person}</option>)}</select></label>
            <fieldset className="perm-fieldset"><legend>1. Select Module</legend><label className="perm-module-select"><span className="perm-module-select-icon"><modalConfig.Icon size={21}/></span><select value={form.module} onChange={(event) => changeModalModule(event.target.value)}>{MODULE_CONFIG.map((item) => <option key={item.key} value={item.key}>{item.key}</option>)}</select><ChevronRight size={17}/></label></fieldset>
            <fieldset className="perm-fieldset"><legend>2. Select Employee / Resource</legend><div className="perm-radio-list">
              {[{ value: "all", label: "All Employees" }, { value: "specific employee", label: "Specific Employee" }, ...(modalConfig.hasFields ? [{ value: "specific timesheet", label: "Specific Timesheet" }] : [])].map((option) => <label className="perm-radio-option" key={option.value}><input type="radio" name="perm-resource-scope" checked={form.employeeScope === option.value} onChange={() => changeForm("employeeScope", option.value)}/><span>{option.label}</span>{option.value === "specific employee" && form.employeeScope === option.value && <select aria-label="Select employee" value={form.employee} onChange={(event) => changeForm("employee", event.target.value)}><option value="">Select Employee</option>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select>}{option.value === "specific timesheet" && form.employeeScope === option.value && <><select aria-label="Select employee" value={form.employee} onChange={(event) => { changeForm("employee", event.target.value); changeForm("timesheet", ""); }}><option value="">Select Employee</option>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select><select aria-label="Select Timesheet (Optional)" value={form.timesheet} onChange={(event) => changeForm("timesheet", event.target.value)}><option value="">Select Timesheet (Optional)</option>{specificTimesheet.map((item) => <option key={item}>{item}</option>)}</select></>}</label>)}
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

          <aside className="perm-summary-card"><header><span><ShieldCheck size={22} fill="currentColor"/></span><h3>Access Summary</h3></header><dl><dt>Module</dt><dd>{form.module}</dd><dt>Employee</dt><dd>{form.employeeScope === "all" ? "All Employees" : form.employee || "Not selected"}</dd><dt>Access Type</dt><dd>{summaryAccess}</dd>{modalConfig.hasFields && <><dt>Fields</dt><dd>{summaryFields}</dd></>}<dt>Scope</dt><dd>{summaryScope}</dd><dt>Expires</dt><dd>{formatDate(form.expiry)}</dd></dl><div className="perm-success"><span><Check size={18}/></span><p>{confirmation}</p></div></aside>
        </div>
        {activeConflict && <aside className="perm-conflict-warning" role="status"><p><Info size={17}/><span>{form.user} already has access to {resourceFor(activeConflict, modalConfig)}: {orderedAccessTypes(activeConflict.accessTypes, activeConflict.module).map(titleCase).join(" + ")}.</span></p><div><label><input type="radio" name="perm-conflict-resolution" value="update" checked={conflictResolution === "update"} onChange={() => setConflictResolution("update")}/>Update existing rule</label><label><input type="radio" name="perm-conflict-resolution" value="separate" checked={conflictResolution === "separate"} onChange={() => setConflictResolution("separate")}/>Add as a separate rule</label></div></aside>}
        <footer className="perm-modal-footer"><button type="button" className="perm-secondary-button" onClick={closeModal}>Cancel</button><button type="button" className="perm-primary-button" disabled={!canSave} onClick={saveRule}><Check size={18}/>Save Access</button></footer>
      </section>
    </div>}
    {pendingDelete && <div className="perm-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeleteDialog(); }}><section className="perm-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="perm-delete-title" aria-describedby="perm-delete-description"><button type="button" className="perm-confirm-close" aria-label="Cancel removal" onClick={closeDeleteDialog}><X size={18}/></button><h2 id="perm-delete-title">Remove access?</h2><p id="perm-delete-description">{pendingDelete.rule.user} will lose {orderedAccessTypes(pendingDelete.rule.accessTypes, pendingDelete.module).map(titleCase).join(", ")} access to {resourceFor(pendingDelete.rule, MODULE_CONFIG.find((item) => item.key === pendingDelete.module))}.</p><footer><button type="button" className="perm-secondary-button" onClick={closeDeleteDialog}>Cancel</button><button type="button" className="perm-remove-button" ref={removeButtonRef} onClick={removeRule}>Remove</button></footer></section></div>}
    {toast && <div className="perm-toast" role="status" aria-live="polite"><span>Access removed</span><button type="button" ref={toastUndoRef} onClick={undoRemoval}><Undo2 size={16}/>Undo</button></div>}
  </main>;
}
