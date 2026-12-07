import React, { useEffect, useMemo, useState } from "react";
import { Shield, Building2, Users, UserRound, Briefcase, Search, Plus, Pencil, Trash2, X, ChevronDown, Check, LockKeyhole, UserPlus, SlidersHorizontal, Menu } from "lucide-react";
import { useOrganizations, useUsers, useAssignments } from "./Orgstore";
import { usePermissionSystem } from "./permissionSystem";
import "./RolesStart.css";

const MODULES = ["Employees", "Scheduler", "Timesheets", "Leave and Permissions", "Payslips", "Compliance Documents", "Performance Review", "Goals Review", "Job Portal", "Onboarding", "Offboarding", "HR Reports", "Settings"];
const PERMISSIONS = { Employees: ["View", "Create", "Edit", "Delete", "Manage"], Scheduler: ["View", "Create", "Edit", "Delete", "Approve", "Manage"], Timesheets: ["View", "Create", "Edit", "Approve", "Reject", "Manage"], "Leave and Permissions": ["View", "Create", "Edit", "Approve", "Reject", "Manage"], Payslips: ["View", "Create", "Edit", "Approve", "Manage"], "Compliance Documents": ["View", "Create", "Edit", "Delete", "Approve", "Manage"], "Performance Review": ["View", "Create", "Edit", "Approve", "Manage"], "Goals Review": ["View", "Create", "Edit", "Approve", "Reject", "Manage"], "Job Portal": ["View", "Create", "Edit", "Delete", "Manage"], Onboarding: ["View", "Create", "Edit", "Approve", "Manage"], Offboarding: ["View", "Create", "Edit", "Approve", "Manage"], "HR Reports": ["View", "Create", "Manage"], Settings: ["View", "Edit", "Manage"] };
const TEMPLATES = [
  { name: "HR Support", description: "Supports day-to-day people operations and employee services.", category: "Human Resources", responsibilities: ["Employee information management", "HR documentation", "Leave management support", "Employee coordination"] },
  { name: "Support Manager", description: "Keeps team operations organized and on schedule.", category: "Management", responsibilities: ["Team coordination", "Schedule management", "Timesheet monitoring", "Employee follow-up"] },
  { name: "Department Coordinator", description: "Coordinates people, scheduling, and reporting across a department.", category: "Operations", responsibilities: ["Department employee management", "Team scheduling", "Department reporting", "Coordination activities"] },
];
const EMPLOYEES = [
  { id: "e1", name: "Maya Patel", designation: "HR Operations Specialist", department: "People Operations" },
  { id: "e2", name: "Aarav Mehta", designation: "Software Engineer", department: "Engineering" },
  { id: "e3", name: "Priya Nair", designation: "People Partner", department: "People Operations" },
  { id: "e4", name: "Rahul Sharma", designation: "Financial Analyst", department: "Finance" },
  { id: "e5", name: "Ananya Rao", designation: "Operations Lead", department: "Operations" },
  { id: "e6", name: "Ishaan Kapoor", designation: "Talent Acquisition Partner", department: "People Operations" },
];
export const SYSTEM_ROLES = [
  { id: "system-super", name: "Super Admin", description: "Full platform access and organization oversight.", icon: Shield, category: "System", fixed: true },
  { id: "system-org", name: "Organization Admin", description: "Manages organization settings, people, and access.", icon: Building2, category: "System", fixed: true },
  { id: "system-manager", name: "Manager", description: "Supports team operations and employee approvals.", icon: Briefcase, category: "System", fixed: true },
  { id: "system-employee", name: "Employee", description: "Accesses personal information and assigned services.", icon: UserRound, category: "System", fixed: true },
];
const SAMPLE_ROLES = [
  { id: "custom-hr", name: "HR Administrator", description: "Coordinates employee records and HR processes.", parentId: "system-org", category: "Human Resources", responsibilities: ["Employee information management", "HR documentation", "Leave management support"], permissions: { Employees: ["View", "Create", "Edit"], "Leave and Permissions": ["View", "Approve"], "Compliance Documents": ["View", "Create"] } },
  { id: "custom-assistant-manager", name: "Support Manager", description: "Coordinates schedules and team follow-up.", parentId: "system-manager", category: "Management", responsibilities: ["Team coordination", "Schedule management", "Timesheet monitoring"], permissions: { Scheduler: ["View", "Edit"], Timesheets: ["View", "Approve"] } },
  { id: "custom-payroll", name: "Payroll Administrator", description: "Maintains payroll records and payslip workflows.", parentId: "system-org", category: "Finance", responsibilities: ["Payroll coordination", "Payslip review", "Payroll reporting"], permissions: { Payslips: ["View", "Create", "Edit"], "HR Reports": ["View"] } },
];
const SAMPLE_ASSIGNMENTS = [
  { id: "a1", roleId: "custom-hr", employeeId: "e3", responsibility: "HR Support", assignedAt: "2026-10-14", status: "Active" },
  { id: "a2", roleId: "custom-assistant-manager", employeeId: "e5", responsibility: "Team Coordinator", assignedAt: "2026-10-21", status: "Active" },
  { id: "a3", roleId: "system-manager", employeeId: "e2", responsibility: "Support Manager", assignedAt: "2026-11-03", status: "Active" },
];
const seed = { roles: SAMPLE_ROLES, assignments: SAMPLE_ASSIGNMENTS };
const slug = (value) => String(value || "demo-organization").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "demo-organization";
const organizationStorageId = (organization) => String(organization?.id || slug(organization?.name));
const emptyForm = () => ({ name: "", description: "", parentId: "system-org", category: "Human Resources", responsibilitiesText: "", permissions: {} });
const initials = (name) => String(name || "?").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

function readOrgData(key) {
  try {
    const stored = localStorage.getItem(key);
    if (stored) return { ...seed, ...JSON.parse(stored) };
    return seed;
  } catch (error) { return seed; }
}

export function readRolesAndAssignmentsForOrganization(organization) {
  return { ...readOrgData(`lernevo:roles-assistants:v1:${encodeURIComponent(organizationStorageId(organization))}`), employees: EMPLOYEES };
}

function RoleModal({ initial, roles, onClose, onSave }) {
  const [form, setForm] = useState(() => initial ? { ...initial, responsibilitiesText: (initial.responsibilities || []).join("\n"), permissions: initial.permissions || {} } : emptyForm());
  const [template, setTemplate] = useState("");
  const [message, setMessage] = useState("");
  const change = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setPermission = (module, permission, checked) => setForm((current) => {
    const next = { ...current.permissions, [module]: [...(current.permissions[module] || [])] };
    next[module] = checked ? [...new Set([...next[module], permission])] : next[module].filter((item) => item !== permission);
    if (!next[module].length) delete next[module];
    return { ...current, permissions: next };
  });
  const selectedPermissions = Object.entries(form.permissions).flatMap(([module, values]) => values.map((value) => `${module}:${value}`));
  const setAllPermissions = (enabled) => change("permissions", enabled ? Object.fromEntries(MODULES.map((module) => [module, [...PERMISSIONS[module]]])) : {});
  const selectTemplate = (name) => {
    setTemplate(name);
    const item = TEMPLATES.find((candidate) => candidate.name === name);
    if (item) setForm((current) => ({ ...current, name: item.name, description: item.description, category: item.category, responsibilitiesText: item.responsibilities.join("\n") }));
  };
  const submit = (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setMessage("Add a role name to continue.");
    onSave({ ...form, name: form.name.trim(), description: form.description.trim(), responsibilities: form.responsibilitiesText.split("\n").map((item) => item.trim()).filter(Boolean) });
  };
  return <div className="rs-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="rs-modal" onSubmit={submit}>
      <header className="rs-modal-head"><div><span className="rs-eyebrow">ROLE DESIGN</span><h2>{initial?.id ? "Edit custom role" : "Create custom role"}</h2><p>Shape responsibilities and access for this organization.</p></div><button type="button" className="rs-icon-btn" aria-label="Close" onClick={onClose}><X size={18}/></button></header>
      <div className="rs-modal-body">
        <section className="rs-form-section"><div className="rs-section-title"><span>01</span><div><h3>Role details</h3><p>Start with a clear title and reporting line.</p></div></div>
          {!initial && <label className="rs-field">Start from a template<select value={template} onChange={(event) => selectTemplate(event.target.value)}><option value="">Blank role</option>{TEMPLATES.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>}
          <div className="rs-form-grid"><label className="rs-field">Role name<input autoFocus value={form.name} onChange={(event) => change("name", event.target.value)} placeholder="e.g. Recruitment Coordinator" /></label><label className="rs-field">Role category<input value={form.category} onChange={(event) => change("category", event.target.value)} placeholder="e.g. Human Resources" /></label></div>
          <label className="rs-field">Description<textarea rows="2" value={form.description} onChange={(event) => change("description", event.target.value)} placeholder="What is this role responsible for?" /></label>
          <div className="rs-form-grid"><label className="rs-field">Reports to<select value={form.parentId} onChange={(event) => change("parentId", event.target.value)}>{roles.filter((role) => role.id !== initial?.id).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label><label className="rs-field">Responsibilities <span className="rs-field-hint">One per line</span><textarea rows="3" value={form.responsibilitiesText} onChange={(event) => change("responsibilitiesText", event.target.value)} placeholder="Employee coordination\nDepartment reporting" /></label></div>
        </section>
        <section className="rs-form-section"><div className="rs-section-title"><span>02</span><div><h3>Permission configuration</h3><p>Grant only the access this role needs.</p></div></div>
          <div className="rs-permission-tools"><span><LockKeyhole size={14}/> {selectedPermissions.length} permissions selected</span><div><button type="button" onClick={() => setAllPermissions(true)}>Select all</button><button type="button" onClick={() => setAllPermissions(false)}>Clear all</button></div></div>
          <div className="rs-permission-scroll"><table className="rs-permission-table"><thead><tr><th>Module</th>{["View", "Create", "Edit", "Delete", "Approve", "Reject", "Manage"].map((name) => <th key={name}>{name}</th>)}</tr></thead><tbody>{MODULES.map((module) => <tr key={module}><th>{module}</th>{["View", "Create", "Edit", "Delete", "Approve", "Reject", "Manage"].map((permission) => <td key={permission}>{PERMISSIONS[module].includes(permission) ? <input aria-label={`${permission} ${module}`} type="checkbox" checked={(form.permissions[module] || []).includes(permission)} onChange={(event) => setPermission(module, permission, event.target.checked)} /> : <span className="rs-not-applicable">—</span>}</td>)}</tr>)}</tbody></table></div>
          <div className="rs-security-note"><Shield size={15}/><span>Custom roles stay within organization permissions and can’t receive Super Admin access. Support assignments don’t grant admin permissions.</span></div>
        </section>
      </div>
      <footer className="rs-modal-foot">{message && <span className="rs-form-error">{message}</span>}<button type="button" className="rs-button rs-button-plain" onClick={onClose}>Cancel</button><button type="submit" className="rs-button rs-button-primary"><Check size={15}/> Save role</button></footer>
    </form>
  </div>;
}

export default function RolesStart({ organizationId, organizationName, employees: suppliedEmployees }) {
  const { hasPermission, setActiveOrganization } = usePermissionSystem();
  const [organizations] = useOrganizations();
  const [users] = useUsers();
  const [organizationAssignments] = useAssignments();
  const [selectedOrganizationKey, setSelectedOrganizationKey] = useState(() => {
    try { return organizationId || localStorage.getItem("lv-permissions-active-organization") || (organizations[0] ? organizationStorageId(organizations[0]) : slug(organizationName)); }
    catch { return organizationId || (organizations[0] ? organizationStorageId(organizations[0]) : slug(organizationName)); }
  });
  const selectedOrganization = organizations.find((organization) => organizationStorageId(organization) === selectedOrganizationKey) || organizations[0];
  const organizationKey = selectedOrganization ? organizationStorageId(selectedOrganization) : organizationId || slug(organizationName);
  const currentOrganizationName = selectedOrganization?.name || organizationName || "Lernevo Tech";
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const actualEmployees = useMemo(() => {
    const sameOrganization = (person) => String(person.organization || person.org || "").trim().toLowerCase() === currentOrganizationName.trim().toLowerCase();
    const userPeople = (users || []).filter((person) => sameOrganization(person) && person.status !== "Inactive").map((person) => ({
      id: `user-${person.id}`,
      sourceId: person.id,
      name: person.name || person.userName || person.email || "Unnamed employee",
      email: person.email || "",
      designation: person.role || "Employee",
      department: person.department || "General",
    }));
    const assignmentPeople = (organizationAssignments || []).filter((person) => sameOrganization(person) && person.status !== "Inactive").map((person) => ({
      id: `assignment-${person.id}`,
      sourceId: person.id,
      name: person.userName || person.name || person.email || "Unnamed employee",
      email: person.email || "",
      designation: person.jobCode || "Associate",
      department: organizations.find((item) => item.name === person.organization)?.department || "General",
    }));
    const unique = new Map();
    [...userPeople, ...assignmentPeople].forEach((person) => unique.set((person.email || person.name).toLowerCase(), person));
    return [...unique.values()];
  }, [users, organizationAssignments, organizations, currentOrganizationName]);
  const usesSampleRoster = !suppliedEmployees && actualEmployees.length === 0;
  const employees = suppliedEmployees || (actualEmployees.length ? actualEmployees : EMPLOYEES);
  const employeeDirectory = useMemo(() => [...employees, ...EMPLOYEES.filter((sample) => !employees.some((person) => person.id === sample.id))], [employees]);
  const storageKey = `lernevo:roles-assistants:v1:${encodeURIComponent(organizationKey)}`;
  const [data, setData] = useState(() => readOrgData(storageKey));
  const [dataStorageKey, setDataStorageKey] = useState(storageKey);
  const [selectedRoleId, setSelectedRoleId] = useState("system-org");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All roles");
  const [modal, setModal] = useState(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [responsibility, setResponsibility] = useState("HR Operations Support");
  const [customResponsibility, setCustomResponsibility] = useState("");
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [notice, setNotice] = useState("");
  const [assignmentEdit, setAssignmentEdit] = useState(null);
  const [activeTab, setActiveTab] = useState("Assistants");

  useEffect(() => { setActiveOrganization(selectedOrganization); setData(readOrgData(storageKey)); setDataStorageKey(storageKey); setSelectedRoleId("system-org"); setSelectedEmployees([]); }, [storageKey, selectedOrganization, setActiveOrganization]);
  useEffect(() => { if (dataStorageKey !== storageKey) return; try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch (error) { /* browser storage can be unavailable */ } window.dispatchEvent(new Event("lv-roles-assistants")); }, [storageKey, data, dataStorageKey]);
  useEffect(() => { if (!notice) return undefined; const timer = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => {
    document.body.classList.add("rs-roles-page");
    return () => document.body.classList.remove("rs-roles-page", "rs-mobile-nav-open");
  }, []);
  useEffect(() => {
    document.body.classList.toggle("rs-mobile-nav-open", mobileNavigationOpen);
    return () => document.body.classList.remove("rs-mobile-nav-open");
  }, [mobileNavigationOpen]);

  const allRoles = useMemo(() => [...SYSTEM_ROLES, ...(data.roles || [])], [data.roles]);
  const role = allRoles.find((item) => item.id === selectedRoleId) || SYSTEM_ROLES[1];
  const visibleRoles = allRoles.filter((item) => {
    const query = search.toLowerCase().trim();
    return (!query || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query)) && (filter === "All roles" || (filter === "System roles" ? item.fixed : !item.fixed));
  });
  const roleAssignments = (data.assignments || []).filter((item) => item.roleId === role.id);
  const parentName = allRoles.find((item) => item.id === role.parentId)?.name || "Organization Admin";
  const assignableEmployees = employees.filter((employee) => `${employee.name} ${employee.designation} ${employee.department}`.toLowerCase().includes(employeeSearch.toLowerCase()) && !roleAssignments.some((item) => item.employeeId === employee.id));

  const saveRole = (form) => {
    if (modal?.role ? !hasPermission("roles.update") : !hasPermission("roles.create")) return;
    const duplicate = allRoles.some((item) => item.id !== modal?.role?.id && item.name.toLowerCase() === form.name.toLowerCase());
    if (duplicate) return setNotice("A role with that name already exists.");
    const roleData = { ...form, id: modal?.role?.id || `role-${Date.now()}`, category: form.category || "General", parentId: form.parentId || "system-org" };
    const roleById = Object.fromEntries(allRoles.map((item) => [item.id, item]));
    let ancestor = roleById[roleData.parentId];
    const visited = new Set();
    while (ancestor && !visited.has(ancestor.id)) {
      if (ancestor.id === roleData.id) return setNotice("That reporting line would create a circular hierarchy.");
      visited.add(ancestor.id);
      ancestor = roleById[ancestor.parentId];
    }
    setData((current) => ({ ...current, roles: modal?.role ? current.roles.map((item) => item.id === roleData.id ? roleData : item) : [...current.roles, roleData] }));
    setSelectedRoleId(roleData.id); setModal(null); setActiveTab("Details"); setNotice(modal?.role ? "Role updated." : "Custom role created.");
  };
  const removeRole = (item) => {
    if (!hasPermission("roles.delete")) return;
    const count = (data.assignments || []).filter((assignment) => assignment.roleId === item.id && assignment.status === "Active").length;
    if (count) { setNotice(`Reassign or remove ${count} active assignment${count === 1 ? "" : "s"} before deleting this role.`); return; }
    if (!window.confirm(`Delete ${item.name}? This can’t be undone.`)) return;
    setData((current) => ({ ...current, roles: current.roles.filter((candidate) => candidate.id !== item.id), assignments: current.assignments.filter((assignment) => assignment.roleId !== item.id) }));
    if (selectedRoleId === item.id) setSelectedRoleId("system-org"); setNotice("Custom role deleted.");
  };
  const assignEmployees = () => {
    if (!hasPermission("roles.assignments.manage")) return;
    if (!selectedEmployees.length) { setNotice("Select at least one employee first."); return; }
    const assignedAt = new Date().toISOString().slice(0, 10);
    const responsibilityName = responsibility === "Custom" ? customResponsibility.trim() : responsibility;
    if (!responsibilityName) { setNotice("Enter a responsibility name first."); return; }
    setData((current) => ({ ...current, assignments: [...current.assignments, ...selectedEmployees.filter((id) => !current.assignments.some((assignment) => assignment.roleId === role.id && assignment.employeeId === id && assignment.status === "Active")).map((employeeId, index) => ({ id: `assignment-${Date.now()}-${index}`, roleId: role.id, employeeId, responsibility: responsibilityName, assignedAt, status: "Active" }))] }));
    setSelectedEmployees([]); setEmployeeSearch(""); setNotice(`${selectedEmployees.length} support assignment${selectedEmployees.length === 1 ? "" : "s"} assigned.`);
  };
  const saveAssignmentEdit = (assignmentId, nextResponsibility) => {
    if (!hasPermission("roles.assignments.manage")) return;
    if (!nextResponsibility.trim()) return setNotice("Responsibility can’t be empty.");
    setData((current) => ({ ...current, assignments: current.assignments.map((item) => item.id === assignmentId ? { ...item, responsibility: nextResponsibility.trim() } : item) })); setAssignmentEdit(null); setNotice("Assignment updated.");
  };
  const removeAssignment = (assignment) => { if (hasPermission("roles.assignments.manage")) setData((current) => ({ ...current, assignments: current.assignments.filter((item) => item.id !== assignment.id) })); };
  const toggleEmployee = (id) => setSelectedEmployees((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const systemUserCount = (id) => {
    const matchingRoles = { "system-super": ["super admin", "super_admin"], "system-org": ["organization admin", "org admin", "organization_admin"], "system-manager": ["manager"], "system-employee": ["employee"] }[id] || [];
    return (users || []).filter((person) => String(person.organization || "").toLowerCase() === currentOrganizationName.toLowerCase() && matchingRoles.includes(String(person.role || "").toLowerCase())).length;
  };
  const countRoleUsers = (item) => item.fixed ? systemUserCount(item.id) : data.assignments.filter((assignment) => assignment.roleId === item.id && assignment.status === "Active").length;
  const roleMembers = role.fixed
    ? employees.filter((employee) => (users || []).some((person) => person.id != null && employee.sourceId === person.id && String(person.organization || "").toLowerCase() === currentOrganizationName.toLowerCase() && String(person.role || "").toLowerCase() === role.name.toLowerCase()))
    : roleAssignments.filter((assignment) => assignment.status === "Active").map((assignment) => employeeDirectory.find((employee) => employee.id === assignment.employeeId)).filter(Boolean);

  return <main className="rs-page">
    <button className="rs-mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} />
    <header className="rs-page-header"><div><div className="rs-breadcrumb">Organization &amp; People <span>/</span> Roles &amp; Responsibilities</div><div className="rs-title-row"><div className="rs-title-copy"><button className="rs-mobile-menu" aria-label="Open navigation" aria-expanded={mobileNavigationOpen} onClick={() => setMobileNavigationOpen(true)}><Menu size={19}/></button><div><h1>Roles &amp; Responsibilities</h1><p>Define responsibilities, manage access, and coordinate support across your organization.</p></div></div>{hasPermission("roles.create") && <button className="rs-button rs-button-primary rs-create" onClick={() => setModal({ role: null })}><Plus size={17}/> Create Custom Role</button>}</div></div></header>
    <div className="rs-org-context"><span className="rs-org-mark"><Building2 size={16}/></span><div><small>MANAGING ROLES FOR</small><b>{currentOrganizationName}</b></div><label className="rs-org-selector"><span>Organization</span><select aria-label="Select organization" value={organizationStorageId(selectedOrganization) || organizationKey} onChange={(event) => setSelectedOrganizationKey(event.target.value)}>{organizations.map((organization) => <option key={organizationStorageId(organization)} value={organizationStorageId(organization)}>{organization.name}</option>)}</select></label></div>
    {notice && <div className="rs-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
    <section className="rs-stats" aria-label="Roles summary"><article><span className="rs-stat-icon rs-blue"><Shield size={18}/></span><div><small>System roles</small><strong>04</strong></div><span className="rs-stat-foot">Platform managed</span></article><article><span className="rs-stat-icon rs-violet"><SlidersHorizontal size={18}/></span><div><small>Custom roles</small><strong>{data.roles.length.toString().padStart(2, "0")}</strong></div><span className="rs-stat-foot">Organization owned</span></article><article><span className="rs-stat-icon rs-green"><Users size={18}/></span><div><small>Employees</small><strong>{employees.length.toString().padStart(2, "0")}</strong></div><span className="rs-stat-foot">{usesSampleRoster ? "Sample roster" : "Organization roster"}</span></article><article><span className="rs-stat-icon rs-amber"><UserPlus size={18}/></span><div><small>Active Support Assignments</small><strong>{data.assignments.filter((item) => item.status === "Active").length.toString().padStart(2, "0")}</strong></div><span className="rs-stat-foot">Role assignments</span></article></section>
    <section className="rs-workspace"><aside className="rs-role-panel"><div className="rs-panel-heading"><div><h2>Roles</h2><p>System &amp; custom access</p></div><span>{allRoles.length}</span></div><label className="rs-search"><Search size={15}/><input aria-label="Search roles" placeholder="Search roles..." value={search} onChange={(event) => setSearch(event.target.value)}/></label><label className="rs-role-filter"><SlidersHorizontal size={14}/><select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All roles</option><option>System roles</option><option>Custom roles</option></select><ChevronDown size={14}/></label><div className="rs-role-list">{visibleRoles.map((item) => { const Icon = item.fixed ? item.icon : Briefcase; return <button key={item.id} className={`rs-role-card ${selectedRoleId === item.id ? "is-selected" : ""}`} onClick={() => { setSelectedRoleId(item.id); setSelectedEmployees([]); setActiveTab("Assistants"); }}><span className={`rs-role-icon ${item.fixed ? "system-icon" : "custom-icon"}`}><Icon size={17}/></span><span className="rs-role-copy"><b>{item.name}</b><small>{item.fixed ? "System role" : item.category}</small></span><span className="rs-role-count">{countRoleUsers(item)}<small>{item.fixed ? "members" : "support assignments"}</small></span><ChevronDown className="rs-role-arrow" size={15}/></button>; })}{!visibleRoles.length && <div className="rs-empty-small">No roles match your search.</div>}</div>{hasPermission("roles.create") && <button className="rs-add-role" onClick={() => setModal({ role: null })}><Plus size={15}/> Add custom role</button>}</aside>
      <div className="rs-main-panel"><section className="rs-selected-card"><div className="rs-selected-identity"><span className={`rs-selected-icon ${role.fixed ? "system-icon" : "custom-icon"}`}>{role.fixed ? <role.icon size={21}/> : <Briefcase size={21}/>}</span><div><div className="rs-name-line"><h2>{role.name}</h2><span className={`rs-badge ${role.fixed ? "badge-system" : "badge-custom"}`}>{role.fixed ? "System role" : "Custom role"}</span></div><p>{role.description}</p></div></div><div className="rs-selected-actions">{!role.fixed && hasPermission("roles.update") && <button className="rs-button rs-button-outline" onClick={() => setModal({ role })}><Pencil size={14}/> Edit role</button>}{!role.fixed && hasPermission("roles.delete") && <button className="rs-icon-btn rs-delete-role" title="Delete custom role" aria-label="Delete custom role" onClick={() => removeRole(role)}><Trash2 size={16}/></button>}<div className="rs-member-stack">{roleMembers.slice(0, 3).map((employee) => <span key={employee.id} title={employee.name}>{initials(employee.name)}</span>)}</div><small>{countRoleUsers(role)} {role.fixed ? "members" : "support assignments"}</small></div></section>
        <div className="rs-tabs" role="tablist"><button className={activeTab === "Assistants" ? "active" : ""} onClick={() => setActiveTab("Assistants")}>Support Assignments <span>{roleAssignments.length}</span></button><button className={activeTab === "Details" ? "active" : ""} onClick={() => setActiveTab("Details")}>Role Details</button><button className={activeTab === "Hierarchy" ? "active" : ""} onClick={() => setActiveTab("Hierarchy")}>Reporting structure</button></div>
        {activeTab === "Assistants" && <div className="rs-tab-content"><section className="rs-assignment-card"><div className="rs-content-heading"><div><h3>Support Assignments</h3><p>Select one or more employees and define their support responsibility.</p></div><span className="rs-subtle-pill"><UserPlus size={13}/> Multi-select</span></div><div className="rs-assign-controls"><label className="rs-field rs-employee-field">Search employees<div className="rs-input-icon"><Search size={15}/><input value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} placeholder="Find by name, title or department" /></div></label><label className="rs-field rs-responsibility-field">Support Responsibility<select value={responsibility} onChange={(event) => setResponsibility(event.target.value)}><option>HR Operations Support</option><option>HR Support</option><option>Support Manager</option><option>Team Coordinator</option><option>Payroll Support</option><option>Department Coordinator</option><option>Custom</option></select></label>{responsibility === "Custom" && <label className="rs-field rs-custom-responsibility">Custom responsibility<input value={customResponsibility} onChange={(event) => setCustomResponsibility(event.target.value)} placeholder="Enter a responsibility"/></label>}</div>
          <div className="rs-employee-picker">{assignableEmployees.map((employee) => <button key={employee.id} className={`rs-employee-option ${selectedEmployees.includes(employee.id) ? "chosen" : ""}`} onClick={() => toggleEmployee(employee.id)}><span className="rs-avatar">{initials(employee.name)}</span><span className="rs-employee-name"><b>{employee.name}</b><small>{employee.designation} · {employee.department}</small></span><span className="rs-check">{selectedEmployees.includes(employee.id) && <Check size={14}/>}</span></button>)}{!assignableEmployees.length && <div className="rs-no-employees">{employeeSearch ? "No available employees match that search." : "All matching employees already have this role assignment."}</div>}</div>
          {selectedEmployees.length > 0 && <div className="rs-selected-chips"><small>SELECTED</small>{selectedEmployees.map((id) => { const employee = employees.find((item) => item.id === id); return <span className="rs-chip" key={id}>{employee?.name}<button aria-label={`Remove ${employee?.name}`} onClick={() => toggleEmployee(id)}><X size={12}/></button></span>; })}</div>}
          <div className="rs-assignment-footer"><span>Support assignments don’t change role permissions.</span>{hasPermission("roles.assignments.manage") && <button className="rs-button rs-button-primary" onClick={assignEmployees}><UserPlus size={15}/> Assign {selectedEmployees.length || "support members"}</button>}</div>
        </section>
        <section className="rs-assistant-table-card"><div className="rs-content-heading"><div><h3>Currently assigned support members</h3><p>People supporting this role within {currentOrganizationName}.</p></div><span className="rs-count-badge">{roleAssignments.length} assigned</span></div><div className="rs-table-wrap"><table className="rs-table"><thead><tr><th>Employee</th><th>Designation</th><th>Responsibility</th><th>Assigned date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{roleAssignments.map((assignment) => { const employee = employeeDirectory.find((item) => item.id === assignment.employeeId) || { name: "Former employee", designation: "—" }; return <tr key={assignment.id}><td><div className="rs-person"><span className="rs-avatar">{initials(employee.name)}</span><b>{employee.name}</b></div></td><td>{employee.designation}</td><td>{assignmentEdit?.id === assignment.id ? <div className="rs-inline-edit"><input autoFocus value={assignmentEdit.value} onChange={(event) => setAssignmentEdit({ ...assignmentEdit, value: event.target.value })}/><button aria-label="Save assignment" onClick={() => saveAssignmentEdit(assignment.id, assignmentEdit.value)}><Check size={14}/></button><button aria-label="Cancel edit" onClick={() => setAssignmentEdit(null)}><X size={14}/></button></div> : <span className="rs-responsibility-pill">{assignment.responsibility}</span>}</td><td>{new Date(`${assignment.assignedAt}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</td><td><span className="rs-status"><i/> {assignment.status}</span></td><td><div className="rs-row-actions"><button title="Edit assignment" aria-label="Edit assignment" onClick={() => setAssignmentEdit({ id: assignment.id, value: assignment.responsibility })}><Pencil size={14}/></button><button title="Remove assignment" aria-label="Remove assignment" onClick={() => removeAssignment(assignment)}><Trash2 size={14}/></button></div></td></tr>; })}{!roleAssignments.length && <tr><td colSpan="6"><div className="rs-table-empty"><span><Users size={19}/></span><b>No support members assigned yet</b><small>Choose employees above to provide support for this role.</small></div></td></tr>}</tbody></table></div></section></div>}
        {activeTab === "Details" && <div className="rs-detail-grid"><section className="rs-detail-card"><span className="rs-detail-icon"><Briefcase size={17}/></span><small>ROLE CATEGORY</small><h3>{role.category || "System"}</h3><p>{role.description}</p><div className="rs-detail-divider"/><small>REPORTS TO</small><h3>{role.fixed ? "Platform hierarchy" : parentName}</h3></section><section className="rs-detail-card"><span className="rs-detail-icon"><Check size={17}/></span><small>RESPONSIBILITIES</small>{(role.responsibilities || ["Organization role administration", "Role based access overview"]).map((item) => <div className="rs-responsibility-line" key={item}><Check size={14}/>{item}</div>)}{!role.fixed && <><div className="rs-detail-divider"/><small>PERMISSIONS</small><div className="rs-permission-summary">{Object.entries(role.permissions || {}).flatMap(([module, values]) => values.map((value) => <span key={`${module}-${value}`}>{module} · {value}</span>)).slice(0, 10)}{!Object.keys(role.permissions || {}).length && <span>No permissions configured yet</span>}</div>{hasPermission("roles.update") && <button className="rs-button rs-button-outline rs-edit-permissions" onClick={() => setModal({ role })}><Pencil size={14}/> Edit permissions</button>}</>}</section></div>}
        {activeTab === "Hierarchy" && <section className="rs-hierarchy-card"><div className="rs-content-heading"><div><h3>Reporting structure</h3><p>A simple view of this organization’s role hierarchy.</p></div>{!role.fixed && hasPermission("roles.update") && <button className="rs-button rs-button-outline" onClick={() => setModal({ role })}><Pencil size={14}/> Change reporting line</button>}</div><div className="rs-tree"><div className="rs-tree-node"><span className="rs-tree-icon"><Shield size={15}/></span><span><b>Super Admin</b><small>Platform oversight</small></span><span className="rs-tree-usercount">1 user</span></div><div className="rs-tree-child"><div className="rs-tree-node"><span className="rs-tree-icon"><Building2 size={15}/></span><span><b>Organization Admin</b><small>Organization leadership</small></span><span className="rs-tree-usercount">2 users</span></div><div className="rs-tree-child rs-tree-branch">{allRoles.filter((item) => item.parentId === "system-org" || item.parentId === "system-manager").map((item) => <div className={`rs-tree-node ${item.id === role.id ? "current" : ""}`} key={item.id}><span className="rs-tree-icon"><Briefcase size={14}/></span><span><b>{item.name}</b><small>{item.fixed ? "System role" : item.category}</small></span><span className="rs-tree-usercount">{countRoleUsers(item)} users</span></div>)}<div className="rs-tree-node"><span className="rs-tree-icon"><UserRound size={14}/></span><span><b>Employee</b><small>Individual contributors</small></span><span className="rs-tree-usercount">{systemUserCount("system-employee")} users</span></div></div></div></div><p className="rs-hierarchy-hint">Custom roles can report to an existing system or custom role. A role cannot report to itself.</p></section>}
      </div>
    </section>
    {hasPermission("roles.create") && <section className="rs-template-strip"><div><span className="rs-template-mark"><Briefcase size={16}/></span><div><b>Role templates</b><small>Get started quickly, then tailor each role to your organization.</small></div></div><div className="rs-template-list">{TEMPLATES.map((item) => <button key={item.name} onClick={() => setModal({ role: { ...item, id: null, parentId: "system-org", permissions: {} } })}><span>{item.name}</span><Plus size={14}/></button>)}</div></section>}
    <footer className="rs-demo-note"><LockKeyhole size={14}/><span>Frontend demonstration · Permission settings shown here are illustrative and do not provide production security enforcement.</span></footer>
    {modal && <RoleModal initial={modal.role} roles={allRoles} onClose={() => setModal(null)} onSave={saveRole}/>}
  </main>;
}

