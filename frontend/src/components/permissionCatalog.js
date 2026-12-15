import { ACCESS_CATALOG } from "./accessCatalog";
import { PERMISSION_SECTIONS } from "./permissionSystem";

const REQUIRED_MODULES = [
  ["organizations", "Organizations", "organization-people"],
  ["users", "Users", "organization-people"],
  ["user_assignments", "User Assignments", "organization-people"],
  ["job_codes", "Job Codes", "organization-people"],
  ["scheduler", "Scheduler", "hr-operations"],
  ["timesheets", "Timesheets", "hr-operations"],
  ["leave", "Leave and Permissions", "hr-operations"],
  ["payslips", "Payslips", "hr-operations"],
  ["compliance_documents", "Compliance Documents", "hr-operations"],
  ["performance", "Performance Review", "hr-operations"],
  ["goals", "Goals Review", "hr-operations"],
  ["job_portal", "Job Portal", "hr-operations"],
  ["onboarding", "Onboarding", "hr-operations"],
  ["offboarding", "Offboarding", "hr-operations"],
  ["hr_reports", "HR Reports", "hr-operations"],
  ["settings", "Settings", "hr-operations"],
];

const shortKey = (key, module) => key.startsWith(`${module}.`) ? key.slice(module.length + 1) : key;
const descriptions = Object.fromEntries(PERMISSION_SECTIONS.flatMap((section) => section.modules).flatMap((module) => module.permissions.map((permission) => [permission.key, permission.label])));

function getBasePermissions(moduleKey) {
  const module = PERMISSION_SECTIONS.flatMap((section) => section.modules).find((item) => item.id === moduleKey);
  return module?.permissions || [];
}

function detailedCatalog(moduleKey) {
  const sourceKey = ({ scheduler: "Scheduler", timesheets: "Timesheet", leave: "Leave & Permissions", payslips: "Payslip", onboarding: "Onboarding" })[moduleKey];
  const source = sourceKey && ACCESS_CATALOG[sourceKey];
  if (!source) return null;
  const baseKeys = new Set(getBasePermissions(moduleKey).map((item) => item.key));
  const groups = source.groups.map((group) => {
    const items = group.items.map((item) => {
      const key = `${source.permissionModule}.${item.key}`;
      return { key, label: item.label, description: item.desc || "", requires: (item.requires || []).map((required) => `${source.permissionModule}.${required}`) };
    }).filter((item) => baseKeys.has(item.key));
    return { id: group.id, label: group.label, items };
  }).filter((group) => group.items.length);
  return groups.length ? groups : null;
}

function inferredGroups(moduleKey, permissions) {
  const buckets = {};
  permissions.forEach((permission) => {
    const tail = shortKey(permission.key, moduleKey);
    const bucket = tail.includes(".") ? tail.split(".")[0] : "access";
    (buckets[bucket] ||= []).push({ key: permission.key, label: permission.label, description: "" });
  });
  const names = { access: "Access", employees: "Employee directory", records: "Workspace records", status: "Status controls", assignments: "Assignments", applicants: "Applicants", settlement: "Final settlements" };
  return Object.entries(buckets).map(([id, items]) => ({ id, label: names[id] || `${id.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase())} details`, items }));
}

export const PERMISSION_MODULES = REQUIRED_MODULES.map(([key, label, section]) => {
  const base = getBasePermissions(key);
  const detailed = detailedCatalog(key);
  return { key, label, section, groups: detailed || inferredGroups(key, base) };
});

export const PERMISSION_BY_KEY = Object.fromEntries(PERMISSION_MODULES.flatMap((module) => module.groups.flatMap((group) => group.items.map((item) => [item.key, item]))));
export const PERMISSION_KEYS_BY_MODULE = Object.fromEntries(PERMISSION_MODULES.map((module) => [module.key, module.groups.flatMap((group) => group.items.map((item) => item.key))]));

// Existing module catalogs are authoritative; labels in the permission system fill only missing display text.
PERMISSION_MODULES.forEach((module) => module.groups.forEach((group) => group.items.forEach((item) => {
  if (!item.label) item.label = descriptions[item.key] || item.key;
})));
