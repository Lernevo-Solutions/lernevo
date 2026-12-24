import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useOrganizations } from "./Orgstore";
import { catalogActions, catalogPreset } from "./accessCatalog";
import { fetchMyPermissions } from "../api";

const PERMISSION_STORAGE_PREFIX = "lernevo:iam-permissions:v1:";
const ACTIVE_ORGANIZATION_KEY = "lv-permissions-active-organization";
const PERMISSIONS_CHANGED_EVENT = "lv-permissions";
const USER_OVERRIDES_KEY = "__userOverrides";

const USER_GRANTS_KEY = "lernevo:user-grants:v1";
const TEST_USER_KEY = "lv-test-user";
const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { return {}; } };
export const getTestUser = () => { try { return localStorage.getItem(TEST_USER_KEY) || ""; } catch { return ""; } };
export function setTestUser(name) {
  try { if (name) localStorage.setItem(TEST_USER_KEY, name); else localStorage.removeItem(TEST_USER_KEY); } catch { /* unavailable */ }
  window.dispatchEvent(new Event("lv-permissions"));
}
/** Saves what the Permissions page gave to each person (Timesheet + Scheduler). */
export function saveUserGrants(rulesByModule) {
  const next = {};
  // people managed before stay managed, so removing everything means no access
  Object.keys(readJson(USER_GRANTS_KEY)).forEach((name) => { next[name] = {}; });
  [["Timesheet", "timesheets"], ["Scheduler", "scheduler"]].forEach(([moduleKey, prefix]) => {
    (rulesByModule[moduleKey] || []).forEach((r) => {
      const grants = (next[r.user.toLowerCase()] ||= {});
      r.accessTypes.forEach((type) => {
        const key = `${prefix}.${type}`;
        const expiry = r.expiry || "";
        if (!(key in grants) || !expiry || (grants[key] && expiry > grants[key])) grants[key] = expiry;
      });
    });
  });
  try { localStorage.setItem(USER_GRANTS_KEY, JSON.stringify(next)); } catch { /* unavailable */ }
  window.dispatchEvent(new Event("lv-permissions"));
}
/** true / false when the person is managed on the Permissions page, otherwise null (role decides). */
function userGrant(permissionKey) {
  if (!/^(timesheets|scheduler)\./.test(permissionKey)) return null;
  const user = readJson("lernevo_user");
  const name = String(getTestUser() || user.name || user.full_name || "").trim().toLowerCase();
  const grants = readJson(USER_GRANTS_KEY)[name];
  if (!grants) return null;
  if (!(permissionKey in grants)) return false;
  const d = new Date();
  const today = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return !grants[permissionKey] || grants[permissionKey] >= today;
}

const organizationKey = (organization) => String(organization?.id || String(organization?.name || "demo-organization").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "demo-organization");
const organizationStorageKey = (organization) => `${PERMISSION_STORAGE_PREFIX}${encodeURIComponent(organizationKey(organization))}`;
const roleKeyFromName = (name) => String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const makePermissions = (prefix, actions) => actions.map(([id, label]) => ({ key: `${prefix}.${id}`, label }));
const definition = (id, label, section, actions, route) => ({ id, label, section, route, permissions: makePermissions(id, actions) });

export const PERMISSION_SECTIONS = [
  {
    id: "organization-people", label: "Organization & People", modules: [
      definition("organizations", "Organizations", "organization-people", [["view", "View organizations"], ["create", "Create organizations"], ["update", "Update organization details"], ["delete", "Delete organizations"], ["status.change", "Change organization status"], ["employees.view", "View employee directory"], ["employees.create", "Add organization employees"], ["records.manage", "Manage organization workspace records"]], "/organizations"),
      definition("users", "Users", "organization-people", [["view", "View users"], ["create", "Create users"], ["update", "Update users"], ["delete", "Delete users"], ["status.change", "Change user status"]], "/users"),
      definition("user_assignments", "User Assignments", "organization-people", [["view", "View user assignments"], ["create", "Create assignments"], ["update", "Update assignments"], ["delete", "Delete assignments"], ["import", "Import assignments"], ["export", "Export assignments"]], "/user-assignments"),
      definition("job_codes", "Job Codes", "organization-people", [["view", "View job codes"], ["create", "Create job codes"], ["update", "Update job codes"], ["delete", "Delete job codes"], ["status.change", "Change job code status"]], "/job"),
      definition("roles", "Roles & Responsibilities", "organization-people", [["view", "View roles"], ["create", "Create custom roles"], ["update", "Update custom roles"], ["delete", "Delete custom roles"], ["assignments.manage", "Manage support assignments"]], "/roles-assistants"),
      definition("permissions", "Permissions", "organization-people", [["view", "View permission settings"], ["configure", "Configure role permissions"], ["reset", "Reset role permissions"]], "/permissions"),
    ],
  },
  {
    id: "hr-operations", label: "HR Operations", modules: [
      definition("scheduler", "Scheduler", "hr-operations", catalogActions("Scheduler"), "/timesheet?tab=scheduler"),
      definition("timesheets", "Timesheets", "hr-operations", catalogActions("Timesheet"), "/timesheet?tab=timesheet"),
      definition("my_timesheet", "My Timesheet", "hr-operations", [["view", "View my timesheet"], ["details", "Open day details"], ["view.overtime", "View overtime and break data"], ["view.leave", "View leave and holiday markers"], ["create", "Fill a missing entry"], ["update", "Edit my entries"], ["approve", "Approve a day"]], "/employeetimesheet"),
      definition("leave", "Leave and Permissions", "hr-operations", catalogActions("Leave & Permissions"), "/leave-permission"),
      definition("payslips", "Payslips", "hr-operations", catalogActions("Payslip"), "/payslip"),
      definition("compliance_documents", "Compliance Documents", "hr-operations", [["view", "View compliance documents"], ["upload", "Upload documents"], ["update", "Update documents"], ["delete", "Delete documents"], ["approve", "Approve documents"], ["download", "Download documents"]], "/document"),
      definition("performance", "Performance Review", "hr-operations", [["view", "View performance reviews"], ["create", "Create reviews"], ["update", "Update reviews"], ["delete", "Delete reviews"], ["approve", "Approve reviews"], ["export", "Export reviews"]], "/performance"),
      definition("goals", "Goals Review", "hr-operations", [["view", "View goals"], ["create", "Create goals"], ["update", "Update goals"], ["delete", "Delete goals"], ["approve", "Approve goals"], ["export", "Export goals"]], "/goals"),
      definition("job_portal", "Job Portal", "hr-operations", catalogActions("Job Portal"), "/jobportal"),
      definition("onboarding", "Onboarding", "hr-operations", catalogActions("Onboarding"), "/onboarding"),
      definition("offboarding", "Offboarding", "hr-operations", catalogActions("Offboarding"), "/offboarding"),
      definition("hr_reports", "HR Reports", "hr-operations", [["view", "View HR reports"], ["export", "Export reports"], ["print", "Print reports"]], "/hrreport"),
      definition("settings", "Settings", "hr-operations", [["view", "View settings"], ["update", "Update settings"]], "/settings"),
    ],
  },
];

export const ALL_PERMISSION_MODULES = PERMISSION_SECTIONS.flatMap((section) => section.modules);
const ALL_PERMISSION_KEYS = ALL_PERMISSION_MODULES.flatMap((module) => module.permissions.map(({ key }) => key));
const HR_PAGE_KEYS = ALL_PERMISSION_KEYS.filter((key) => /^(job_portal|onboarding|offboarding)\./.test(key));
const roleDefaults = {
  admin: HR_PAGE_KEYS,
  "hr-manager": HR_PAGE_KEYS,
  "super-admin": ALL_PERMISSION_KEYS,
  "organization-admin": ALL_PERMISSION_KEYS,
  "org-admin": ALL_PERMISSION_KEYS,
  manager: [...catalogPreset("Scheduler", "Viewer"), ...catalogPreset("Timesheet", "Viewer"), "timesheets.approve", "timesheets.approve.bulk", "user_assignments.view"],
  employee: [],
};

export function readOrganizationPermissions(organization) {
  try { return JSON.parse(localStorage.getItem(organizationStorageKey(organization)) || "{}"); }
  catch { return {}; }
}

export function getRolesForOrganization(organization) {
  const key = `lernevo:roles-assistants:v1:${encodeURIComponent(organizationKey(organization))}`;
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    return Array.isArray(data.roles) ? data.roles : [];
  } catch { return []; }
}

function identityForRole(roleName, organization) {
  const normalized = roleKeyFromName(roleName);
  const aliases = { "super-admin": "system-super", "organization-admin": "system-org", "org-admin": "system-org", manager: "system-manager", employee: "system-employee" };
  if (aliases[normalized]) return aliases[normalized];
  return getRolesForOrganization(organization).find((role) => roleKeyFromName(role.name) === normalized)?.id || normalized;
}

function readSignedInPermissionUserId() {
  try {
    const user = JSON.parse(localStorage.getItem("lernevo_user") || localStorage.getItem("user") || "{}");
    const email = user.email || localStorage.getItem("email");
    if (email) return `email:${String(email).trim().toLowerCase()}`;
    const userCode = user.user_code || user.userCode;
    if (userCode) return `code:${String(userCode).trim().toLowerCase()}`;
    const userId = user.id || user.userId || user.user_id;
    return userId ? `id:${String(userId)}` : "";
  } catch { return ""; }
}

function getEffectivePermissions(roleId, roleName, stored, userId) {
  const roleKey = roleKeyFromName(roleName);
  const defaults = roleDefaults[roleKey] || [];
  const overrides = stored?.[roleId];
  const userOverrides = userId ? stored?.[USER_OVERRIDES_KEY]?.[roleId]?.[userId] : null;
  return new Set(ALL_PERMISSION_KEYS.filter((key) => {
    if (userOverrides && Object.prototype.hasOwnProperty.call(userOverrides, key)) return userOverrides[key] === true;
    if (overrides && typeof overrides === "object") return overrides[key] === true;
    return defaults.includes(key);
  }));
}

function saveIndividualAssignments(organization, targets, permissionKeys) {
  const next = readOrganizationPermissions(organization);
  const userOverrides = { ...(next[USER_OVERRIDES_KEY] || {}) };
  const selected = new Set(permissionKeys);
  const assignableKeys = ALL_PERMISSION_KEYS.filter((key) => /^(organizations|users|user_assignments|job_codes|roles|scheduler|timesheets|my_timesheet|leave|payslips|compliance_documents|job_portal|onboarding|offboarding)\./.test(key));
  targets.forEach((person) => {
    const id = person.email ? `email:${String(person.email).trim().toLowerCase()}`
      : person.code ? `code:${String(person.code).trim().toLowerCase()}`
        : person.id ? `id:${String(person.id)}` : `name:${String(person.name || "").trim().toLowerCase()}`;
    const normalizedRole = roleKeyFromName(person.role || person.designation || "employee");
    const roleId = identityForRole(normalizedRole, organization);
    const roleUsers = { ...(userOverrides[roleId] || {}) };
    roleUsers[id] = { ...(roleUsers[id] || {}), ...Object.fromEntries(assignableKeys.map((key) => [key, selected.has(key)])) };
    userOverrides[roleId] = roleUsers;
  });
  next[USER_OVERRIDES_KEY] = userOverrides;
  try { localStorage.setItem(organizationStorageKey(organization), JSON.stringify(next)); } catch { /* browser storage may be unavailable */ }
  window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
}

const PermissionContext = createContext(null);

export function PermissionsProvider({ children }) {
  const [organizations] = useOrganizations();
  const [revision, setRevision] = useState(0);
  const [currentUserId, setCurrentUserId] = useState(readSignedInPermissionUserId);
  const [roleName, setRoleName] = useState(() => {
    try { return localStorage.getItem("lv-role") || "Super Admin"; } catch { return "Super Admin"; }
  });
  const [organizationId, setOrganizationId] = useState(() => {
    try { return localStorage.getItem(ACTIVE_ORGANIZATION_KEY) || ""; } catch { return ""; }
  });
  const organization = organizations.find((item) => organizationKey(item) === organizationId) || organizations[0] || null;
  const currentOrganizationId = organization ? organizationKey(organization) : "demo-organization";
  const roleId = identityForRole(roleName, organization);
  const stored = readOrganizationPermissions(organization);
  const permissions = useMemo(() => getEffectivePermissions(roleId, roleName, stored, currentUserId), [roleId, roleName, stored, currentUserId]);
  const [serverAccess, setServerAccess] = useState(null);

  useEffect(() => {
    const load = () => {
      const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
      if (!token) { setServerAccess(null); return; }
      fetchMyPermissions().then(setServerAccess).catch(() => setServerAccess(null));
    };
    load();
    window.addEventListener("lv-user", load);
    window.addEventListener(PERMISSIONS_CHANGED_EVENT, load);
    return () => {
      window.removeEventListener("lv-user", load);
      window.removeEventListener(PERMISSIONS_CHANGED_EVENT, load);
    };
  }, []);

  useEffect(() => {
    const syncRole = () => {
      try { setRoleName(localStorage.getItem("lv-role") || "Super Admin"); } catch { setRoleName("Super Admin"); }
    };
    const syncUser = () => setCurrentUserId(readSignedInPermissionUserId());
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("lv-role", syncRole);
    window.addEventListener("storage", syncRole);
    window.addEventListener("storage", syncUser);
    window.addEventListener("lv-user", syncUser);
    window.addEventListener(PERMISSIONS_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("lv-role", syncRole);
      window.removeEventListener("storage", syncRole);
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("lv-user", syncUser);
      window.removeEventListener(PERMISSIONS_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const setActiveOrganization = useCallback((nextOrganization) => {
    const nextId = typeof nextOrganization === "string" ? nextOrganization : organizationKey(nextOrganization);
    try { localStorage.setItem(ACTIVE_ORGANIZATION_KEY, nextId); } catch { /* browser storage may be unavailable */ }
    setOrganizationId(nextId);
    window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
  }, []);
  const hasPermission = useCallback((permissionKey) => {
    // Allow Super Admin page navigation while leaving action permissions intact.
    // The sidebar role selector alone must not grant access to another account.
    const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
    const signedInRole = localStorage.getItem("user_role") || readJson("lernevo_user").role;
    if (token && roleKeyFromName(signedInRole) === "super-admin" && roleKeyFromName(roleName) === "super-admin"
      && /^[a-z_]+\.view$/.test(permissionKey) && ALL_PERMISSION_KEYS.includes(permissionKey)) return true;
    // Login pannirukkanga, aana server access innum varala: edhaiyum allow panna koodadhu
    if (!serverAccess && token) return false;
    const [module] = permissionKey.split(".");
    if (serverAccess?.managed && serverAccess.modules.includes(module)) {
      // edhaavadhu oru access irundhaa view um undu (backend access.py maadhiri)
      if (permissionKey === `${module}.view`) return serverAccess.permissions.some((key) => key.startsWith(`${module}.`));
      return serverAccess.permissions.includes(permissionKey);
    }
    const signedIn = readSignedInPermissionUserId();
    const individual = signedIn ? stored?.[USER_OVERRIDES_KEY]?.[roleId]?.[signedIn] : null;
    if (individual && Object.prototype.hasOwnProperty.call(individual, permissionKey)) return individual[permissionKey] === true;
    return userGrant(permissionKey) ?? permissions.has(permissionKey);
  }, [permissions, stored, roleId, roleName, serverAccess]);
  const assignPeoplePermissions = useCallback((targets, permissionKeys) => saveIndividualAssignments(organization, targets, permissionKeys), [organization]);
  const saveRolePermissions = useCallback((targetRoleId, nextPermissions) => {
    const next = { ...readOrganizationPermissions(organization), [targetRoleId]: nextPermissions };
    try { localStorage.setItem(organizationStorageKey(organization), JSON.stringify(next)); } catch { /* browser storage may be unavailable */ }
    setRevision((value) => value + 1);
    window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
  }, [organization]);
  const resetRolePermissions = useCallback((targetRoleId) => {
    const next = readOrganizationPermissions(organization);
    delete next[targetRoleId];
    try { localStorage.setItem(organizationStorageKey(organization), JSON.stringify(next)); } catch { /* browser storage may be unavailable */ }
    setRevision((value) => value + 1);
    window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
  }, [organization]);
  const saveUserPermissionOverrides = useCallback((targetRoleId, targetUserId, overrides) => {
    const next = readOrganizationPermissions(organization);
    const userOverrides = { ...(next[USER_OVERRIDES_KEY] || {}) };
    const roleUsers = { ...(userOverrides[targetRoleId] || {}) };
    if (Object.keys(overrides || {}).length) roleUsers[targetUserId] = overrides;
    else delete roleUsers[targetUserId];
    if (Object.keys(roleUsers).length) userOverrides[targetRoleId] = roleUsers;
    else delete userOverrides[targetRoleId];
    if (Object.keys(userOverrides).length) next[USER_OVERRIDES_KEY] = userOverrides;
    else delete next[USER_OVERRIDES_KEY];
    try { localStorage.setItem(organizationStorageKey(organization), JSON.stringify(next)); } catch { /* browser storage may be unavailable */ }
    setRevision((value) => value + 1);
    window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
  }, [organization]);
  const resetUserPermissionOverrides = useCallback((targetRoleId, targetUserId) => {
    saveUserPermissionOverrides(targetRoleId, targetUserId, {});
  }, [saveUserPermissionOverrides]);

  const value = useMemo(() => ({
    roleName, roleId, organization, organizations, organizationId: currentOrganizationId, setActiveOrganization,
    hasPermission, saveRolePermissions, resetRolePermissions, saveUserPermissionOverrides, resetUserPermissionOverrides, assignPeoplePermissions, revision,
  }), [roleName, roleId, organization, organizations, currentOrganizationId, setActiveOrganization, hasPermission, saveRolePermissions, resetRolePermissions, saveUserPermissionOverrides, resetUserPermissionOverrides, assignPeoplePermissions, revision]);
  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}

export function usePermissionSystem() {
  const context = useContext(PermissionContext);
  if (!context) throw new Error("usePermissionSystem must be used inside PermissionsProvider");
  return context;
}

export function useHasPermission(permissionKey) {
  return usePermissionSystem().hasPermission(permissionKey);
}

export function PermissionGate({ permission, children, fallback = null }) {
  return useHasPermission(permission) ? children : fallback;
}

export function getDefaultPermissionKeys(roleName) {
  return [...(roleDefaults[roleKeyFromName(roleName)] || [])];
}

export function notifyPermissionsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PERMISSIONS_CHANGED_EVENT));
}

