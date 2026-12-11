import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Briefcase, CalendarDays, Clock3, Wallet, FileText, Brain,
  Target, UserRoundPlus, UserRoundMinus, Pencil, Trash2, X, ShieldCheck,
  ChevronRight, Plus, Check, Info, Undo2, Eye, SquarePen, BadgeCheck, FileDown, Users, Lock, Search, Copy, Download, AlertTriangle, Hourglass, CircleCheck, ListChecks,
} from "lucide-react";
import "./Permissions.css";
import {
  getCatalog, catalogItems, allAccessKeys, accessLabel, accessTone, presetMap, presetNames, presetForAccess,
  toggleAccess, migrateAccessTypes, GENERIC_ACCESS, hasSensitiveAccess,
} from "./accessCatalog";

const PEOPLE = ["Kumar", "Ravi", "Priya", "Surya", "Arun"];
const EMPLOYEES = ["Navin", "Priya", "Arun", "Kumar", "Ravi", "Surya"];
const GROUPS = ["HR Operations", "Managers", "Payroll Team"];
const GROUP_ICONS = { view: Eye, edit: SquarePen, approve: BadgeCheck, data: FileDown, team: Users, delete: Lock };
const CHIP_LIMIT = 3;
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
const MODULE_CONFIG = [
  { key: "Organization & People", title: "Organization & People Permissions", subtitle: "Manage access to organizations, users and roles", resourceNoun: "Organization", hasFields: false, fields: [], columns: ["User", "Resource", "Access Type", "Actions"], employee: "Navin", Icon: Building2, description: "Manage access to organizations, users and roles" },
  { key: "Timesheet", title: "Timesheet Permissions", subtitle: "Set granular access for timesheet data", resourceNoun: "Timesheet", hasFields: true, fields: ["Clock In", "Clock Out", "Break Hours", "Working Hours", "Overtime", "Work Done / Notes", "Custom Fields", "Shift", "Status", "Date"], columns: ["User", "Resource", "Field / Column", "Access Type", "Actions"], employee: "Navin", specificLabel: "Specific Timesheet", specificPlaceholder: "Select Timesheet (Optional)", specificOptions: (employee) => [`${employee}'s Timesheet`, `${employee}'s Timesheet — Current period`], Icon: CalendarDays, description: "Control who can view, edit or manage timesheets" },
  { key: "Payslip", title: "Payslip Permissions", subtitle: "Manage access to payslip data", resourceNoun: "Payslip", hasFields: true, fields: ["Basic Pay", "Allowances", "Overtime Pay", "Bonus", "Deductions", "Tax / PF", "Net Pay", "Bank Details", "Remarks"], columns: ["User", "Resource", "Field / Column", "Access Type", "Actions"], employee: "Priya", specificLabel: "Specific Payslip", specificPlaceholder: "Select Payslip (Optional)", specificOptions: (employee) => [`${employee}'s Payslip — Current month`, `${employee}'s Payslip — Previous month`], Icon: Wallet, description: "Manage payslip access and actions" },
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

const migrateRule = (rule) => ({ ...rule, accessTypes: migrateAccessTypes(rule.module, rule.accessTypes) });
const migrateLog = (entry) => ({ ...entry, accessTypes: migrateAccessTypes(entry.module, entry.accessTypes) });
const migrateRules = (rulesByModule) => Object.fromEntries(Object.entries(rulesByModule).map(([key, list]) => [key, list.map(migrateRule)]));
const emptyForm = (module) => ({ user: "", module, employeeScope: "specific employee", employee: "", timesheet: "", accessTypes: [], role: "Custom", fieldMode: "all", fields: [], applyTo: "only this employee", group: "", expiry: "" });
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const localDateString = (date = new Date()) => { const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 10); };
const formatDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Never";
const roleForAccess = (moduleKey, accessTypes) => presetForAccess(moduleKey, accessTypes);
const FIELD_PREVIEW = 4;
const daysUntil = (value) => value ? Math.ceil((new Date(`${value}T00:00:00`) - new Date(`${localDateString()}T00:00:00`)) / 86400000) : null;
const EXPIRING_SOON_DAYS = 7;
const logTime = (timestamp) => { const date = new Date(timestamp); return `${date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}, ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`; };

function AccessChips({ moduleKey, types, children }) {
  const preset = getCatalog(moduleKey) ? presetForAccess(moduleKey, types) : "Custom";
  const shown = types.slice(0, CHIP_LIMIT);
  const hidden = types.slice(CHIP_LIMIT);
  return <div className="perm-access-chips">
    {preset !== "Custom" && getCatalog(moduleKey) && <span className="perm-chip perm-chip-role" title={`${preset} preset · ${types.length} permissions`}>{preset}</span>}
    {preset === "Custom" || !getCatalog(moduleKey) ? shown.map((type) => <span key={type} className={`perm-chip perm-chip-${accessTone(moduleKey, type)}`}>{accessLabel(moduleKey, type)}</span>) : null}
    {(preset === "Custom" || !getCatalog(moduleKey)) && hidden.length > 0 && <span className="perm-chip perm-chip-more" title={hidden.map((type) => accessLabel(moduleKey, type)).join("\n")}>+{hidden.length} more</span>}
    {preset !== "Custom" && getCatalog(moduleKey) && <span className="perm-chip perm-chip-more" title={types.map((type) => accessLabel(moduleKey, type)).join("\n")}>{types.length} permissions</span>}
    {children}
  </div>;
}

export default function Permissions() {
  const [selectedModule, setSelectedModule] = useState("Timesheet");
  const [rules, setRules] = useState(() => {
    if (!DEMO_SEED_ENABLED) return migrateRules(SAMPLE_DATA.rules);
    return migrateRules(DEMO_EXTRA_RULES.reduce((seeded, rule) => ({ ...seeded, [rule.module]: [...(seeded[rule.module] || []), rule] }), SAMPLE_DATA.rules));
  });
  const [selections, setSelections] = useState(() => Object.fromEntries(MODULE_CONFIG.map((config) => [config.key, { employee: SAMPLE_DATA.selections[config.key]?.employee || config.employee }])));
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [form, setForm] = useState(() => emptyForm("Timesheet"));
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [activeTab, setActiveTab] = useState("Modules");
  const [tableFilters, setTableFilters] = useState(() => Object.fromEntries(MODULE_CONFIG.map((item) => [item.key, { search: "", access: "All access", status: "All" }])));
  const [effectiveUser, setEffectiveUser] = useState("");
  const [conflictResolution, setConflictResolution] = useState("update");
  const [activityLog, setActivityLog] = useState(() => DEMO_SEED_ENABLED ? DEMO_ACTIVITY_LOG.map(migrateLog) : []);
  const [logFilters, setLogFilters] = useState({ search: "", action: "All", module: "All" });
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
    setForm(emptyForm(selectedModule || "Timesheet"));
    setModalOpen(true);
  }

  function startEdit(rule) {
    setEditingRuleId(rule.id);
    setShowMoreFields(rule.fields.some((field) => (MODULE_CONFIG.find((item) => item.key === rule.module)?.fields || []).indexOf(field) >= FIELD_PREVIEW));
    setForm({ ...rule, role: roleForAccess(rule.module, rule.accessTypes), expiry: rule.expiry || "", accessTypes: [...rule.accessTypes], fields: [...rule.fields] });
    setModalOpen(true);
  }

  function startDuplicate(rule) {
    setEditingRuleId(null);
    setShowMoreFields(rule.fields.some((field) => (MODULE_CONFIG.find((item) => item.key === rule.module)?.fields || []).indexOf(field) >= FIELD_PREVIEW));
    setForm({ ...rule, id: undefined, user: "", role: roleForAccess(rule.module, rule.accessTypes), expiry: rule.expiry || "", accessTypes: [...rule.accessTypes], fields: [...rule.fields] });
    setModalOpen(true);
  }

  function exportRules() {
    if (!config) return;
    const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const header = ["User", "Module", "Resource", "Field / Column", "Access", "Scope", "Expires"];
    const lines = visibleRules.map((rule) => [rule.user, rule.module, resourceFor(rule, config), fieldsFor(rule), rule.accessTypes.map((type) => accessLabel(rule.module, type)).join("; "), titleCase(rule.applyTo), rule.expiry ? formatDate(rule.expiry) : "Never"].map(escape).join(","));
    const blob = new Blob([[header.map(escape).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `${selectedModule.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-permissions.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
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
  const ruleStats = (() => {
    const expired = moduleRules.filter((rule) => rule.expiry && rule.expiry <= localDateString()).length;
    const expiring = moduleRules.filter((rule) => { const days = daysUntil(rule.expiry); return days !== null && days > 0 && days <= EXPIRING_SOON_DAYS; }).length;
    const sensitive = moduleRules.filter((rule) => hasSensitiveAccess(rule.module, rule.accessTypes)).length;
    return { total: moduleRules.length, active: moduleRules.length - expired, expiring, sensitive, users: new Set(moduleRules.map((rule) => rule.user)).size };
  })();
  const filteredLog = activityLog.filter((entry) => (logFilters.action === "All" || entry.action === logFilters.action) && (logFilters.module === "All" || entry.module === logFilters.module) && (!logFilters.search.trim() || `${entry.user} ${entry.resource}`.toLowerCase().includes(logFilters.search.trim().toLowerCase())));
  const visibleRules = employeeFilteredRules.filter((rule) => {
    const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString());
    return (!currentFilters.search.trim() || rule.user.toLowerCase().includes(currentFilters.search.trim().toLowerCase()))
      && (currentFilters.access === "All access" || matchesAccessFilter(rule, currentFilters.access))
      && (currentFilters.status === "All" || (currentFilters.status === "Expired" ? isExpired : !isExpired));
  });

  const accessFilterOptions = getCatalog(selectedModule)
    ? getCatalog(selectedModule).groups.map((group) => ({ value: group.id, label: group.label }))
    : GENERIC_ACCESS.map((item) => ({ value: item.key, label: item.label }));
  function matchesAccessFilter(rule, filterValue) {
    const catalog = getCatalog(rule.module);
    if (!catalog) return rule.accessTypes.includes(filterValue);
    const group = catalog.groups.find((item) => item.id === filterValue);
    return Boolean(group && group.items.some((item) => rule.accessTypes.includes(item.key)));
  }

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

  const modalCatalog = getCatalog(form.module);
  const [accessSearch, setAccessSearch] = useState("");
  function changeAccess(key, on) {
    setForm((current) => { const accessTypes = toggleAccess(current.module, current.accessTypes, key, on); return { ...current, accessTypes, role: roleForAccess(current.module, accessTypes) }; });
  }
  function applyPreset(role) {
    setForm((current) => ({ ...current, role, accessTypes: role === "Custom" ? current.accessTypes : [...(presetMap(current.module)[role] || [])] }));
  }
  function toggleGroup(group, on) {
    setForm((current) => {
      let accessTypes = current.accessTypes;
      group.items.forEach((item) => { accessTypes = toggleAccess(current.module, accessTypes, item.key, on); });
      return { ...current, accessTypes, role: roleForAccess(current.module, accessTypes) };
    });
  }
  const specificTimesheet = form.employee && modalConfig.specificOptions ? modalConfig.specificOptions(form.employee) : [];
  const summaryResource = form.employeeScope === "all" ? `all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : form.employeeScope === "specific timesheet" ? (form.timesheet || `${form.employee || "Selected employee"}'s timesheet`) : (form.employee ? `${form.employee}'s ${modalConfig.resourceNoun.toLowerCase()}` : `selected ${modalConfig.resourceNoun.toLowerCase()}`);
  const summaryAccessTypes = !form.accessTypes.length ? "None selected" : form.accessTypes.length <= 3 ? form.accessTypes.map((type) => accessLabel(form.module, type)).join(" + ") : `${form.accessTypes.length} permissions`;
  const summaryAccess = form.role !== "Custom" ? `${summaryAccessTypes} (${form.role})` : summaryAccessTypes;
  const summaryFields = form.fieldMode === "all" ? "All Columns" : (form.fields.join(", ") || "No fields selected");
  const summaryScope = form.applyTo === "custom group" ? `Custom Group${form.group ? ` · ${form.group}` : ""}` : titleCase(form.applyTo);
  const expiredForm = Boolean(form.expiry && form.expiry <= localDateString());
  const accessPhrase = !form.accessTypes.length ? "..." : form.accessTypes.length <= 3 ? form.accessTypes.map((type) => accessLabel(form.module, type).toLowerCase()).join(", ") : `${form.accessTypes.slice(0, 2).map((type) => accessLabel(form.module, type).toLowerCase()).join(", ")} and ${form.accessTypes.length - 2} more actions`;
  const confirmation = expiredForm ? `${form.user || "This user's"} access to ${summaryResource} expired on ${formatDate(form.expiry)}.` : `${form.user || "The selected user"} will be able to: ${accessPhrase} — ${form.employeeScope === "all" ? `for all employees' ${modalConfig.resourceNoun.toLowerCase()}s` : `only for ${summaryResource}`}${modalConfig.hasFields && form.fieldMode === "specific" ? " (selected fields only)" : ""}.`;
  const sensitiveCount = form.accessTypes.filter((type) => catalogItems(form.module).find((item) => item.key === type)?.risk === "high").length;
  const canSave = Boolean(form.user && form.accessTypes.length && (form.employeeScope !== "specific employee" || form.employee) && (form.employeeScope !== "specific timesheet" || (form.employee && form.timesheet)) && (!modalConfig.hasFields || form.fieldMode !== "specific" || form.fields.length) && (form.applyTo !== "custom group" || form.group) && (!form.expiry || form.expiry >= localDateString()));
  const effectiveRules = effectiveUser ? MODULE_CONFIG.flatMap((moduleConfig) => (rules[moduleConfig.key] || []).filter((rule) => rule.user === effectiveUser).map((rule) => ({ rule, moduleConfig }))) : [];
  const effectiveModules = [...new Set(effectiveRules.map(({ rule }) => rule.module))];
  const effectiveView = <section className="perm-logs-view perm-effective-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Modules</button><button type="button" onClick={() => setActiveTab("Access Logs")}>Access Logs</button><button type="button" className="perm-tab-active" aria-current="page">Effective Access</button></nav></header><div className="perm-effective-body"><label className="perm-effective-user">Select User<select value={effectiveUser} onChange={(event) => setEffectiveUser(event.target.value)}><option value="">Select user</option>{PEOPLE.map((person) => <option key={person}>{person}</option>)}</select></label>{!effectiveUser ? <div className="perm-logs-empty">Select a user to see their access</div> : effectiveRules.length === 0 ? <div className="perm-logs-empty">{effectiveUser} has no access rules yet</div> : <><p className="perm-effective-summary">{effectiveUser} has {effectiveRules.length} access rules across {effectiveModules.length} modules.</p><div className="perm-log-table-wrap"><table className="perm-log-table perm-effective-table"><thead><tr><th>Module</th><th>Resource</th><th>Field / Column</th><th>Access</th><th>Expiry</th></tr></thead><tbody>{effectiveModules.map((moduleName) => <React.Fragment key={moduleName}><tr className="perm-effective-group"><th colSpan="5">{moduleName}</th></tr>{effectiveRules.filter(({ rule }) => rule.module === moduleName).map(({ rule, moduleConfig }) => { const expired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={expired ? "perm-row-expired" : ""}><td>{moduleName}</td><td>{resourceFor(rule, moduleConfig)}</td><td>{fieldsFor(rule, moduleConfig)}</td><td><AccessChips moduleKey={rule.module} types={rule.accessTypes}/></td><td>{formatDate(rule.expiry)}{expired && <span className="perm-effective-expired">Expired</span>}</td></tr>; })}</React.Fragment>)}</tbody></table></div></>}</div></section>;
  const logView = <section className="perm-logs-view"><header className="perm-logs-header"><div className="perm-card-heading"><span className="perm-heading-shield"><ShieldCheck size={21} fill="currentColor"/></span><div><h1>Permissions</h1><p>Manage access for users across modules and resources</p></div></div><nav className="perm-tabs" aria-label="Permissions views"><button type="button" onClick={() => setActiveTab("Modules")}>Modules</button><button type="button" className="perm-tab-active" aria-current="page">Access Logs</button><button type="button" onClick={() => setActiveTab("Effective Access")}>Effective Access</button></nav></header><div className="perm-logs-body"><div className="perm-log-filters"><label className="perm-ap-search"><Search size={15}/><input type="search" placeholder="Search user or resource" value={logFilters.search} onChange={(event) => setLogFilters((current) => ({ ...current, search: event.target.value }))}/></label><select aria-label="Filter by action" value={logFilters.action} onChange={(event) => setLogFilters((current) => ({ ...current, action: event.target.value }))}>{["All", "Granted", "Updated", "Revoked", "Restored"].map((item) => <option key={item} value={item}>{item === "All" ? "All actions" : item}</option>)}</select><select aria-label="Filter by module" value={logFilters.module} onChange={(event) => setLogFilters((current) => ({ ...current, module: event.target.value }))}><option value="All">All modules</option>{MODULE_CONFIG.map((item) => <option key={item.key} value={item.key}>{item.key}</option>)}</select><small>{filteredLog.length} of {activityLog.length} entries</small></div>{filteredLog.length ? <div className="perm-log-table-wrap"><table className="perm-log-table"><thead><tr>{["Time", "Action", "User", "Module", "Resource", "Access", "Performed By"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{filteredLog.map((entry) => <tr key={entry.id}><td>{logTime(entry.timestamp)}</td><td><span className={`perm-log-action perm-log-action-${entry.action.toLowerCase()}`}>{entry.action}</span></td><td>{entry.user}</td><td>{entry.module}</td><td>{entry.resource}</td><td><AccessChips moduleKey={entry.module} types={entry.accessTypes}/>{entry.expiry && <small className="perm-log-expiry">Expires {formatDate(entry.expiry)}</small>}</td><td><span className="perm-performed-by">{entry.performedBy}</span></td></tr>)}</tbody></table></div> : <div className="perm-logs-empty">{activityLog.length ? "No entries match these filters" : "No activity yet"}</div>}</div></section>;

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
          <header className="perm-detail-header"><div className="perm-detail-title"><span className="perm-detail-icon"><config.Icon size={25}/></span><div><h2>{config.title}</h2><p>{config.subtitle}</p></div></div><div className="perm-header-actions"><button type="button" className="perm-secondary-button perm-export-button" onClick={exportRules} disabled={!visibleRules.length}><Download size={16}/>Export CSV</button><button type="button" ref={addButtonRef} className="perm-primary-button" onClick={startAdd}><Plus size={18}/>Add Access</button></div></header>
          <div className="perm-stats" aria-label="Access summary">
            <article className="perm-stat"><span className="perm-stat-icon perm-stat-blue"><ListChecks size={18}/></span><div><b>{ruleStats.total}</b><small>Access rules · {ruleStats.users} {ruleStats.users === 1 ? "user" : "users"}</small></div></article>
            <article className="perm-stat"><span className="perm-stat-icon perm-stat-green"><CircleCheck size={18}/></span><div><b>{ruleStats.active}</b><small>Active</small></div></article>
            <article className="perm-stat"><span className="perm-stat-icon perm-stat-amber"><Hourglass size={18}/></span><div><b>{ruleStats.expiring}</b><small>Expiring in {EXPIRING_SOON_DAYS} days</small></div></article>
            <article className="perm-stat"><span className="perm-stat-icon perm-stat-red"><AlertTriangle size={18}/></span><div><b>{ruleStats.sensitive}</b><small>With sensitive access</small></div></article>
          </div>
          <div className="perm-controls">
            <label className="perm-toolbar-search"><span>Search</span><input type="search" placeholder="Search by user" value={currentFilters.search} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, search: event.target.value } }))}/></label>
            <label className="perm-toolbar-employee"><span>Select Employee</span><select value={selections[selectedModule]?.employee || config.employee} onChange={(event) => setSelections((current) => ({ ...current, [selectedModule]: { ...current[selectedModule], employee: event.target.value } }))}>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select></label>
            <label className="perm-toolbar-access"><span>Access type</span><select value={currentFilters.access} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, access: event.target.value } }))}><option value="All access">All access</option>{accessFilterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            <label className="perm-toolbar-status"><span>Status</span><select value={currentFilters.status} onChange={(event) => setTableFilters((current) => ({ ...current, [selectedModule]: { ...currentFilters, status: event.target.value } }))}><option>All</option><option>Active</option><option>Expired</option></select></label>
            {hasTableFilters && <button type="button" className="perm-clear-filters" onClick={() => setTableFilters((current) => ({ ...current, [selectedModule]: { search: "", access: "All access", status: "All" } }))}>Clear filters</button>}
          </div>
          {hasTableFilters && <p className="perm-result-count">Showing {visibleRules.length} of {employeeFilteredRules.length} rules</p>}
          <div className="perm-table-wrap"><table className="perm-table"><thead><tr>{config.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>
            {visibleRules.map((rule) => { const isExpired = Boolean(rule.expiry && rule.expiry <= localDateString()); return <tr key={rule.id} className={isExpired ? "perm-row-expired" : ""}><td><span className={`perm-avatar perm-avatar-${PEOPLE.indexOf(rule.user) % 5}`}>{rule.user.charAt(0)}</span><b>{rule.user}</b></td><td>{resourceFor(rule, config)}{rule.id === "ts-1" && <small className="perm-resource-note">(All Columns)</small>}</td>{config.hasFields && <td>{fieldsFor(rule)}</td>}<td><AccessChips moduleKey={rule.module} types={rule.accessTypes}>{isExpired && <span className="perm-expired-badge">Expired</span>}{!isExpired && daysUntil(rule.expiry) !== null && daysUntil(rule.expiry) <= EXPIRING_SOON_DAYS && <span className="perm-soon-badge">Expires in {daysUntil(rule.expiry)}d</span>}{hasSensitiveAccess(rule.module, rule.accessTypes) && <span className="perm-sensitive perm-sensitive-row" title="Includes sensitive actions">Sensitive</span>}</AccessChips>{rule.expiry && <small className="perm-expiry-line">Expires {formatDate(rule.expiry)}</small>}</td><td><div className="perm-row-actions"><button type="button" aria-label={`Edit ${rule.user} access`} title="Edit" onClick={() => startEdit(rule)}><Pencil size={18}/></button><button type="button" aria-label={`Duplicate ${rule.user} access`} title="Duplicate for another user" onClick={() => startDuplicate(rule)}><Copy size={18}/></button><button type="button" className="perm-delete-action" aria-label={`Delete ${rule.user} access`} onClick={(event) => openDeleteDialog(event, rule)}><Trash2 size={18}/></button></div></td></tr>; })}
            {!visibleRules.length && <tr><td colSpan={config.columns.length} className="perm-no-rules">{moduleRules.length ? "No matching access rules" : "No access rules yet"}</td></tr>}
          </tbody></table></div>
          
        </>}
      </section>
    </div>}

    {modalOpen && <div className="perm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
      <section className="perm-modal" role="dialog" aria-modal="true" aria-labelledby="perm-modal-title" ref={dialogRef}>
        <header className="perm-modal-header"><span className="perm-modal-plus"><Plus size={25}/></span><div><h2 id="perm-modal-title">{editingRuleId ? "Edit Access" : "Add Access"}</h2><p>Grant specific permission for a module, resource and field</p></div><button type="button" className="perm-modal-close" aria-label="Close" onClick={closeModal}><X size={22}/></button></header>
        <div className={`perm-modal-grid${modalConfig.hasFields ? " perm-modal-has-fields" : " perm-modal-no-fields"}${modalCatalog ? " perm-modal-catalog" : ""}`}>
          <div className="perm-form-column">
            <label className="perm-field-label">Grant Access To<select ref={userSelectRef} value={form.user} onChange={(event) => changeForm("user", event.target.value)}><option value="">Select user</option>{PEOPLE.map((person) => <option key={person}>{person}</option>)}</select></label>
            <fieldset className="perm-fieldset"><legend>1. Select Module</legend><label className="perm-module-select"><span className="perm-module-select-icon"><modalConfig.Icon size={21}/></span><select value={form.module} onChange={(event) => { const next = event.target.value; setForm((current) => ({ ...emptyForm(next), user: current.user })); setShowMoreFields(false); }}>{MODULE_CONFIG.map((item) => <option key={item.key} value={item.key}>{item.key}</option>)}</select><ChevronRight size={17}/></label></fieldset>
            <fieldset className="perm-fieldset"><legend>2. Select Employee / Resource</legend><div className="perm-radio-list">
              {[{ value: "all", label: "All Employees" }, { value: "specific employee", label: "Specific Employee" }, ...(modalConfig.specificLabel ? [{ value: "specific timesheet", label: modalConfig.specificLabel }] : [])].map((option) => <label className="perm-radio-option" key={option.value}><input type="radio" name="perm-resource-scope" checked={form.employeeScope === option.value} onChange={() => changeForm("employeeScope", option.value)}/><span>{option.label}</span>{option.value === "specific employee" && form.employeeScope === option.value && <select aria-label="Select employee" value={form.employee} onChange={(event) => changeForm("employee", event.target.value)}><option value="">Select Employee</option>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select>}{option.value === "specific timesheet" && form.employeeScope === option.value && <><select aria-label="Select employee" value={form.employee} onChange={(event) => { changeForm("employee", event.target.value); changeForm("timesheet", ""); }}><option value="">Select Employee</option>{EMPLOYEES.map((employee) => <option key={employee}>{employee}</option>)}</select><select aria-label={modalConfig.specificPlaceholder} value={form.timesheet} onChange={(event) => changeForm("timesheet", event.target.value)}><option value="">{modalConfig.specificPlaceholder}</option>{specificTimesheet.map((item) => <option key={item}>{item}</option>)}</select></>}</label>)}
            </div></fieldset>
            {!modalCatalog && <fieldset className="perm-fieldset"><legend>3. Select Access Type</legend><label className="perm-role-label">Role<select value={form.role} onChange={(event) => applyPreset(event.target.value)}>{[...presetNames(form.module), "Custom"].map((name) => <option key={name}>{name}</option>)}</select></label><div className="perm-access-options">{GENERIC_ACCESS.map(({ key: type, desc }) => <label key={type}><input type="checkbox" checked={form.accessTypes.includes(type)} onChange={(event) => changeAccess(type, event.target.checked)}/><b>{titleCase(type)}</b><span>{desc}</span></label>)}</div></fieldset>}
          </div>

          <div className="perm-form-column perm-form-column-center">
            {modalConfig.hasFields && <fieldset className="perm-fieldset"><legend>4. Select Fields (Optional) <Info size={16}/></legend><div className="perm-radio-list perm-field-mode"><label className="perm-radio-option"><input type="radio" name="perm-field-mode" checked={form.fieldMode === "all"} onChange={() => changeForm("fieldMode", "all")}/><span>All Fields (Full Access)</span></label><label className="perm-radio-option"><input type="radio" name="perm-field-mode" checked={form.fieldMode === "specific"} onChange={() => changeForm("fieldMode", "specific")}/><span>Specific Fields</span></label></div>{form.fieldMode === "specific" && <div className="perm-field-box">{modalConfig.fields.slice(0, showMoreFields ? undefined : FIELD_PREVIEW).map((field) => <label key={field}><input type="checkbox" checked={form.fields.includes(field)} onChange={(event) => changeForm("fields", event.target.checked ? [...form.fields, field] : form.fields.filter((item) => item !== field))}/>{field}</label>)}{!showMoreFields && <button type="button" className="perm-more-fields" onClick={() => setShowMoreFields(true)}><Plus size={14}/>{modalConfig.fields.length - FIELD_PREVIEW} more fields</button>}</div>}</fieldset>}
            <fieldset className="perm-fieldset"><legend>{modalConfig.hasFields ? "5." : "4."} Apply To</legend><div className="perm-radio-list">{[{ value: "only this employee", label: "Only this Employee" }, { value: "all employees", label: "All Employees" }, { value: "custom group", label: "Custom Group" }].map((option) => <label key={option.value} className="perm-radio-option"><input type="radio" name="perm-apply-to" checked={form.applyTo === option.value} onChange={() => changeForm("applyTo", option.value)}/><span>{option.label}</span>{option.value === "custom group" && form.applyTo === option.value && <select aria-label="Select Group" value={form.group} onChange={(event) => changeForm("group", event.target.value)}><option value="">Select Group</option>{GROUPS.map((group) => <option key={group}>{group}</option>)}</select>}</label>)}</div></fieldset>
            <label className="perm-field-label perm-expiry-field">Expires On (Optional)<input type="date" min={localDateString()} value={form.expiry || ""} onChange={(event) => changeForm("expiry", event.target.value)}/><small>Leave empty for no expiry.</small></label>
          </div>

          {modalCatalog && <section className="perm-access-panel" aria-label="Select access types">
            <header className="perm-ap-head">
              <div><h3>3. Select Access Types</h3><p>{form.accessTypes.length} of {allAccessKeys(form.module).length} selected{sensitiveCount > 0 && <span className="perm-sensitive-count"> · {sensitiveCount} sensitive</span>}</p></div>
              <label className="perm-ap-search"><Search size={15}/><input type="search" placeholder="Search access…" value={accessSearch} onChange={(event) => setAccessSearch(event.target.value)}/></label>
            </header>
            <div className="perm-preset-row" role="group" aria-label="Quick presets">
              <span>Quick preset</span>
              {presetNames(form.module).map((name) => <button type="button" key={name} className={`perm-preset${form.role === name ? " perm-preset-on" : ""}`} aria-pressed={form.role === name} onClick={() => applyPreset(name)}>{name}</button>)}
              <button type="button" className="perm-preset perm-preset-clear" onClick={() => setForm((current) => ({ ...current, accessTypes: [], role: "Custom" }))} disabled={!form.accessTypes.length}>Clear</button>
            </div>
            <div className="perm-ap-groups">
              {modalCatalog.groups.map((group) => {
                const GroupIcon = GROUP_ICONS[group.tone] || Eye;
                const items = group.items.filter((item) => !accessSearch.trim() || `${item.label} ${item.desc}`.toLowerCase().includes(accessSearch.trim().toLowerCase()));
                if (!items.length) return null;
                const selectedCount = group.items.filter((item) => form.accessTypes.includes(item.key)).length;
                const allOn = selectedCount === group.items.length;
                return <fieldset key={group.id} className={`perm-ap-group perm-ap-${group.tone}`}>
                  <legend><span className="perm-ap-icon"><GroupIcon size={15}/></span><b>{group.label}</b><small>{selectedCount}/{group.items.length}</small></legend>
                  <button type="button" className="perm-ap-all" onClick={() => toggleGroup(group, !allOn)}>{allOn ? "Clear all" : "Select all"}</button>
                  {items.map((item) => <label key={item.key} className={`perm-ap-item${form.accessTypes.includes(item.key) ? " perm-ap-item-on" : ""}`} title={item.requires?.length ? `Needs: ${item.requires.map((key) => accessLabel(form.module, key)).join(", ")}` : undefined}>
                    <input type="checkbox" checked={form.accessTypes.includes(item.key)} onChange={(event) => changeAccess(item.key, event.target.checked)}/>
                    <span className="perm-ap-copy"><b>{item.label}{item.risk === "high" && <em className="perm-sensitive">Sensitive</em>}</b><small>{item.desc}</small></span>
                  </label>)}
                </fieldset>;
              })}
            </div>
            <p className="perm-ap-note"><Info size={14}/>Selecting Edit, Approve, etc. automatically selects the View access they need.</p>
          </section>}
          <aside className="perm-summary-card"><header><span><ShieldCheck size={22} fill="currentColor"/></span><h3>Access Summary</h3></header><dl><dt>Module</dt><dd>{form.module}</dd><dt>Employee</dt><dd>{form.employeeScope === "all" ? "All Employees" : form.employee || "Not selected"}</dd><dt>Access Type</dt><dd>{summaryAccess}</dd>{modalConfig.hasFields && <><dt>Fields</dt><dd>{summaryFields}</dd></>}<dt>Scope</dt><dd>{summaryScope}</dd><dt>Expires</dt><dd>{formatDate(form.expiry)}</dd></dl><div className="perm-success"><span><Check size={18}/></span><p>{confirmation}</p></div></aside>
        </div>
        {activeConflict && <aside className="perm-conflict-warning" role="status"><p><Info size={17}/><span>{form.user} already has access to {resourceFor(activeConflict, modalConfig)}: {activeConflict.accessTypes.length > 3 ? `${activeConflict.accessTypes.length} permissions` : activeConflict.accessTypes.map((type) => accessLabel(form.module, type)).join(" + ")}.</span></p><div><label><input type="radio" name="perm-conflict-resolution" value="update" checked={conflictResolution === "update"} onChange={() => setConflictResolution("update")}/>Update existing rule</label><label><input type="radio" name="perm-conflict-resolution" value="separate" checked={conflictResolution === "separate"} onChange={() => setConflictResolution("separate")}/>Add as a separate rule</label></div></aside>}
        <footer className="perm-modal-footer"><button type="button" className="perm-secondary-button" onClick={closeModal}>Cancel</button><button type="button" className="perm-primary-button" disabled={!canSave} onClick={saveRule}><Check size={18}/>Save Access</button></footer>
      </section>
    </div>}
    {pendingDelete && <div className="perm-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDeleteDialog(); }}><section className="perm-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="perm-delete-title" aria-describedby="perm-delete-description"><button type="button" className="perm-confirm-close" aria-label="Cancel removal" onClick={closeDeleteDialog}><X size={18}/></button><h2 id="perm-delete-title">Remove access?</h2><p id="perm-delete-description">{pendingDelete.rule.user} will lose {pendingDelete.rule.accessTypes.length > 3 ? `${pendingDelete.rule.accessTypes.length} permissions` : pendingDelete.rule.accessTypes.map((type) => accessLabel(pendingDelete.module, type)).join(", ")} access to {resourceFor(pendingDelete.rule, MODULE_CONFIG.find((item) => item.key === pendingDelete.module))}.</p><footer><button type="button" className="perm-secondary-button" onClick={closeDeleteDialog}>Cancel</button><button type="button" className="perm-remove-button" ref={removeButtonRef} onClick={removeRule}>Remove</button></footer></section></div>}
    {toast && <div className="perm-toast" role="status" aria-live="polite"><span>Access removed</span><button type="button" ref={toastUndoRef} onClick={undoRemoval}><Undo2 size={16}/>Undo</button></div>}
  </main>;
}