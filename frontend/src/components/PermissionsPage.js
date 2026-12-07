import React, { useEffect, useMemo, useState } from "react";
import { Building2, Check, ChevronDown, ChevronRight, LockKeyhole, RotateCcw, Search, ShieldCheck, Users } from "lucide-react";
import { SYSTEM_ROLES, readRolesAndAssignmentsForOrganization } from "./RolesStart";
import { useAssignments, useUsers } from "./Orgstore";
import { usePermissionSystem, PERMISSION_SECTIONS, getDefaultPermissionKeys, readOrganizationPermissions } from "./permissionSystem";
import "./PermissionsPage.css";

const slug = (value) => String(value || "demo-organization").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "demo-organization";
const orgKey = (organization) => String(organization?.id || slug(organization?.name));
const roleIdForName = (name) => ({ "Org Admin": "system-org", "Organization Admin": "system-org", "Super Admin": "system-super", Manager: "system-manager", Employee: "system-employee" }[name] || "");
const roleAliases = { "system-super": ["super admin", "super_admin"], "system-org": ["organization admin", "org admin", "organization_admin"], "system-manager": ["manager"], "system-employee": ["employee"] };
const permissionUserId = (person, fallback = "") => person?.email ? `email:${String(person.email).trim().toLowerCase()}` : person?.code || person?.user_code ? `code:${String(person.code || person.user_code).trim().toLowerCase()}` : `id:${String(person?.id ?? fallback)}`;
const actionName = (key) => {
  const action = key.split(".").slice(1).join(".");
  const known = { view: "View", create: "Create", update: "Edit", delete: "Delete", approve: "Approve", reject: "Reject", export: "Export", manage: "Manage", configure: "Configure", reset: "Reset", "status.change": "Status", "employees.view": "Employee view", "employees.create": "Add employees", "records.manage": "Records", "assignments.manage": "Assignments", "teams.create": "Create teams", "teams.update": "Edit teams", "teams.delete": "Delete teams", "managers.create": "Add managers", "managers.update": "Edit managers", "managers.delete": "Remove managers", "schedule.create": "Create entries", "schedule.update": "Edit entries", "schedule.delete": "Delete entries", import: "Import", generate: "Generate", download: "Download", upload: "Upload", print: "Print", publish: "Publish", "applicants.update": "Applicant status", "documents.manage": "Documents", "orientation.manage": "Orientations", "messages.send": "Messages", relieve: "Relieve", reopen: "Reopen", "settlement.update": "Settlement" };
  return known[action] || action.split(".").map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
};

function expandedRolePath(roleId, roles) {
  const expanded = {};
  let role = roles.find((item) => item.id === roleId);
  const visited = new Set();
  while (role && !visited.has(role.id)) {
    expanded[role.id] = true;
    visited.add(role.id);
    const parentId = role.parentId;
    role = roles.find((item) => item.id === parentId);
  }
  return expanded;
}

function filterRoleTree(roles, query) {
  if (!query) return roles;
  const normalized = query.trim().toLowerCase();
  return roles.reduce((matches, role) => {
    const children = filterRoleTree(role.children, normalized);
    const roleMatches = `${role.name} ${role.description || ""} ${(role.responsibilities || []).join(" ")} ${(role.members || []).map((member) => `${member.name} ${member.detail} ${member.responsibility}`).join(" ")}`.toLowerCase().includes(normalized);
    if (roleMatches || children.length) matches.push({ ...role, children });
    return matches;
  }, []);
}

function RoleTreeItem({ role, depth, expandedRoles, filterActive, selectedRoleId, selectedUserId, onToggle, onSelectRole, onSelectUser }) {
  const expanded = filterActive || Boolean(expandedRoles[role.id]);
  const selected = role.id === selectedRoleId && !selectedUserId;
  return <li className={`permissions-role-card ${selected ? "selected" : ""}`}>
    <div className="permissions-role-line" style={{ "--role-depth": depth }}>
      <button type="button" className="permissions-expand" aria-label={`${expanded ? "Collapse" : "Expand"} ${role.name}`} aria-expanded={expanded} onClick={() => onToggle(role.id)}>{expanded ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}</button>
      <button type="button" className="permissions-role-select" aria-pressed={selected} onClick={() => onSelectRole(role.id)}><b>{role.name}</b><small>{role.count} {role.count === 1 ? "user" : "users"}</small></button>
    </div>
    {expanded && <div className="permissions-role-details">
      {role.members.map((member) => <button type="button" className={`permissions-person ${selectedRoleId === role.id && selectedUserId === member.permissionId ? "selected" : ""}`} key={member.permissionId} aria-pressed={selectedRoleId === role.id && selectedUserId === member.permissionId} onClick={() => onSelectUser(role, member)}><span>{member.name.slice(0, 1).toUpperCase()}</span><div className="permissions-person-copy"><b>{member.name}</b><small>{member.detail}</small>{member.responsibility && <small>{member.responsibility}</small>}</div></button>)}
      {!role.members.length && <p>No users assigned.</p>}
      {role.unresolvedAssignments > 0 && <small className="permissions-unresolved">{role.unresolvedAssignments} assignment{role.unresolvedAssignments === 1 ? "" : "s"} need a matching user record.</small>}
      {role.responsibilities.length > 0 && <div className="permissions-responsibilities"><b>Responsibilities</b>{role.responsibilities.map((item) => <small key={item}>{item}</small>)}</div>}
    </div>}
    {expanded && role.children.length > 0 && <ul className="permissions-role-children">{role.children.map((child) => <RoleTreeItem key={child.id} role={child} depth={depth + 1} expandedRoles={expandedRoles} filterActive={filterActive} selectedRoleId={selectedRoleId} selectedUserId={selectedUserId} onToggle={onToggle} onSelectRole={onSelectRole} onSelectUser={onSelectUser}/>)}</ul>}
  </li>;
}

export default function PermissionsPage() {
  const { organization, organizations, setActiveOrganization, roleName, saveRolePermissions, resetRolePermissions, saveUserPermissionOverrides, resetUserPermissionOverrides, hasPermission } = usePermissionSystem();
  const [users] = useUsers();
  const [assignments] = useAssignments();
  const canConfigure = hasPermission("permissions.configure");
  const canReset = hasPermission("permissions.reset");
  const initialRoleId = roleIdForName(roleName) || "system-org";
  const [selectedRoleId, setSelectedRoleId] = useState(initialRoleId);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState(PERMISSION_SECTIONS[0].id);
  const [expandedRoles, setExpandedRoles] = useState(() => ({ [initialRoleId]: true }));
  const [, setRoleDataRevision] = useState(0);
  const [sectionOpen, setSectionOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [roleSearch, setRoleSearch] = useState("");
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const organizationId = orgKey(organization);
  useEffect(() => {
    const storageKey = `lernevo:roles-assistants:v1:${encodeURIComponent(organizationId)}`;
    const refresh = () => setRoleDataRevision((value) => value + 1);
    const onStorage = (event) => { if (!event.key || event.key === storageKey) refresh(); };
    window.addEventListener("lv-roles-assistants", refresh);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("lv-roles-assistants", refresh); window.removeEventListener("storage", onStorage); };
  }, [organizationId]);
  const roleData = readRolesAndAssignmentsForOrganization(organization);
  const roles = useMemo(() => [...SYSTEM_ROLES, ...(roleData.roles || [])], [roleData]);
  const selectedRole = roles.find((role) => role.id === selectedRoleId) || roles[0];
  const roleRoster = useMemo(() => {
    const customAssignments = Array.isArray(roleData.assignments) ? roleData.assignments : [];
    const organizationName = String(organization?.name || "").trim().toLowerCase();
    const sameOrg = (person) => String(person.organization || person.org || "").trim().toLowerCase() === organizationName && person.status !== "Inactive";
    const allPeople = [...(users || []).filter(sameOrg), ...(assignments || []).filter(sameOrg)];
    const toMember = (person, fallbackId, responsibility = "") => ({
      permissionId: permissionUserId(person, fallbackId),
      name: person.name || person.userName || person.user_name || person.email || person.username || "Unnamed user",
      detail: [person.email, person.department || person.designation || person.jobCode].filter(Boolean).join(" · ") || person.role || "Organization user",
      responsibility,
    });
    const entries = roles.map((role) => {
      const aliases = roleAliases[role.id] || [String(role.name || "").trim().toLowerCase()];
      const members = new Map();
      (users || []).filter((user) => sameOrg(user) && aliases.includes(String(user.role || "").trim().toLowerCase())).forEach((user) => {
        const member = toMember(user, user.id, "Assigned role");
        members.set(member.permissionId, member);
      });
      const support = customAssignments.filter((item) => item.roleId === role.id && item.status === "Active");
      let unresolvedAssignments = 0;
      support.forEach((item) => {
        const assignmentUserId = String(item.employeeId || "");
        const sourceId = assignmentUserId.replace(/^(user|assignment)-/, "");
        const person = allPeople.find((candidate) => String(candidate.id) === sourceId)
          || (roleData.employees || []).find((candidate) => String(candidate.id) === assignmentUserId || String(candidate.sourceId) === sourceId);
        if (!person) { unresolvedAssignments += 1; return; }
        const member = toMember(person, assignmentUserId, item.responsibility || "Support assignment");
        const previous = members.get(member.permissionId);
        members.set(member.permissionId, previous ? { ...previous, responsibility: item.responsibility || previous.responsibility } : member);
      });
      return { ...role, members: [...members.values()], count: members.size, unresolvedAssignments, responsibilities: role.responsibilities || [], children: [] };
    });
    const nodes = new Map(entries.map((role) => [role.id, role]));
    const roots = [];
    entries.forEach((role) => {
      const parent = nodes.get(role.parentId);
      if (parent && parent.id !== role.id) parent.children.push(role);
      else roots.push(role);
    });
    const reachable = new Set();
    const mark = (role) => { if (reachable.has(role.id)) return; reachable.add(role.id); role.children.forEach(mark); };
    roots.forEach(mark);
    entries.filter((role) => !reachable.has(role.id)).forEach((role) => roots.push(role));
    return roots;
  }, [roles, roleData, users, assignments, organization]);
  const flatRoleRoster = useMemo(() => {
    const flattened = [];
    const visit = (role) => { flattened.push(role); role.children.forEach(visit); };
    roleRoster.forEach(visit);
    return flattened;
  }, [roleRoster]);
  const visibleRoleRoster = useMemo(() => filterRoleTree(roleRoster, roleSearch), [roleRoster, roleSearch]);
  const selectedRosterRole = flatRoleRoster.find((role) => role.id === selectedRole?.id);
  const selectedUser = selectedRosterRole?.members.find((member) => member.permissionId === selectedUserId) || null;
  const stored = readOrganizationPermissions(organization);
  const roleOverrides = stored[selectedRole?.id];
  const roleDefaults = getDefaultPermissionKeys(selectedRole?.name);
  const permissionKeys = PERMISSION_SECTIONS.flatMap((item) => item.modules).flatMap((item) => item.permissions.map(({ key }) => key));
  const rolePermissions = Object.fromEntries(permissionKeys.map((key) => [key, roleOverrides && Object.prototype.hasOwnProperty.call(roleOverrides, key) ? roleOverrides[key] === true : roleDefaults.includes(key)]));
  const savedUserOverrides = selectedUser ? (stored.__userOverrides?.[selectedRole?.id]?.[selectedUser.permissionId] || {}) : {};
  const draftMatches = draft?.roleId === selectedRole?.id && (draft?.userId || "") === (selectedUser?.permissionId || "");
  const currentUserOverrides = selectedUser ? (draftMatches ? draft.userOverrides : savedUserOverrides) : {};
  const currentPermissions = draftMatches ? draft.values : selectedUser ? { ...rolePermissions, ...savedUserOverrides } : rolePermissions;
  const section = PERMISSION_SECTIONS.find((item) => item.id === selectedSectionId) || PERMISSION_SECTIONS[0];
  const filteredModules = section.modules.filter((item) => !search || `${item.label} ${item.permissions.map((permission) => permission.label).join(" ")}`.toLowerCase().includes(search.toLowerCase()));
  const allKeys = filteredModules.flatMap((item) => item.permissions.map((permission) => permission.key));
  const customized = selectedUser ? Object.keys(currentUserOverrides).length > 0 : Boolean(roleOverrides);
  const userHasDraft = Boolean(draftMatches && draft);

  const changeRole = (id) => {
    setSelectedRoleId(id);
    setSelectedUserId("");
    setExpandedRoles((state) => ({ ...state, ...expandedRolePath(id, roles) }));
    setDraft(null);
    setSearch("");
  };
  const selectUser = (role, member) => {
    setSelectedRoleId(role.id);
    setSelectedUserId(member.permissionId);
    setExpandedRoles((state) => ({ ...state, ...expandedRolePath(role.id, roles) }));
    setDraft(null);
    setSearch("");
  };
  const setOne = (key, enabled) => {
    if (!canConfigure || !selectedRole) return;
    if (!selectedUser) { setDraft({ roleId: selectedRole.id, userId: "", values: { ...currentPermissions, [key]: enabled } }); return; }
    const overrides = { ...currentUserOverrides };
    if (enabled === rolePermissions[key]) delete overrides[key];
    else overrides[key] = enabled;
    setDraft({ roleId: selectedRole.id, userId: selectedUser.permissionId, userOverrides: overrides, values: { ...rolePermissions, ...overrides } });
  };
  const setAll = (enabled) => {
    if (!canConfigure || !window.confirm(`${enabled ? "Enable" : "Disable"} all permissions in ${section.label}${selectedUser ? ` for ${selectedUser.name}` : ""}?`)) return;
    const values = { ...currentPermissions, ...Object.fromEntries(allKeys.map((key) => [key, enabled])) };
    if (!selectedUser) { setDraft({ roleId: selectedRole.id, userId: "", values }); return; }
    const overrides = { ...currentUserOverrides };
    allKeys.forEach((key) => { if (values[key] === rolePermissions[key]) delete overrides[key]; else overrides[key] = values[key]; });
    setDraft({ roleId: selectedRole.id, userId: selectedUser.permissionId, userOverrides: overrides, values: { ...rolePermissions, ...overrides } });
  };
  const resetOne = (key) => {
    if (!canReset || !selectedUser) return;
    const overrides = { ...currentUserOverrides };
    delete overrides[key];
    setDraft({ roleId: selectedRole.id, userId: selectedUser.permissionId, userOverrides: overrides, values: { ...rolePermissions, ...overrides } });
  };
  const save = () => {
    if (!canConfigure || !selectedRole) return;
    if (selectedUser) {
      const overrides = Object.fromEntries(Object.entries(currentPermissions).filter(([key, value]) => value !== rolePermissions[key]));
      saveUserPermissionOverrides(selectedRole.id, selectedUser.permissionId, overrides);
      setNotice(`Individual permissions saved for ${selectedUser.name}.`);
    } else {
      saveRolePermissions(selectedRole.id, currentPermissions);
      setNotice(`Role permissions saved for ${selectedRole.name}.`);
    }
    setDraft(null);
  };
  const reset = () => {
    if (!canReset || !selectedRole) return;
    if (selectedUser) {
      if (!window.confirm(`Reset ${selectedUser.name}'s permissions to the ${selectedRole.name} role defaults?`)) return;
      resetUserPermissionOverrides(selectedRole.id, selectedUser.permissionId);
      setNotice(`${selectedUser.name}'s individual overrides were reset to role defaults.`);
    } else {
      if (!window.confirm(`Reset ${selectedRole.name} to its default permissions for this organization?`)) return;
      resetRolePermissions(selectedRole.id);
      setNotice(`Default permissions restored for ${selectedRole.name}.`);
    }
    setDraft(null);
  };

  return <main className="permissions-page">
    <header className="permissions-heading"><div><div className="permissions-breadcrumb">Organization &amp; People <span>/</span> Permissions</div><div className="permissions-title"><span><ShieldCheck size={20}/></span><div><h1>Permissions</h1><p>Configure section and action access by organization, role, and user.</p></div></div></div></header>
    <section className="permissions-context"><span><Building2 size={17}/></span><div><small>ORGANIZATION</small><b>{organization?.name || "No organization selected"}</b></div><label>Organization<select value={organizationId} onChange={(event) => { setActiveOrganization(event.target.value); setDraft(null); setSelectedUserId(""); setSelectedRoleId(initialRoleId); setExpandedRoles({ [initialRoleId]: true }); }}>{organizations.map((item) => <option key={item.id || item.name} value={String(item.id || slug(item.name))}>{item.name}</option>)}</select></label></section>
    {!organization && <div className="permissions-notice"><LockKeyhole size={16}/>Create or select an organization before configuring permissions.</div>}
    {notice && <div className="permissions-feedback" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
    <div className="permissions-toolbar"><label>Role<select value={selectedRole?.id || ""} onChange={(event) => changeRole(event.target.value)}>{roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><span className="permissions-user-count"><Users size={16}/>{selectedRosterRole?.count || 0} assigned</span><div className="permissions-main-sections"><span>Main section</span><div role="tablist" aria-label="Permission section">{PERMISSION_SECTIONS.map((item) => <button type="button" role="tab" aria-selected={item.id === selectedSectionId} className={item.id === selectedSectionId ? "selected" : ""} key={item.id} onClick={() => { setSelectedSectionId(item.id); setSearch(""); }}>{item.label}</button>)}</div></div><div className="permissions-state"><span className={customized ? "customized" : "default"}>{selectedUser ? customized ? "Individual override" : "Inherited from role" : customized ? "Customized" : "Default"}</span><small>Current configuration</small></div></div>
    <div className="permissions-workspace">
      <aside className="permissions-roles"><header><div><h2>Roles</h2><p>{roles.length} roles · {flatRoleRoster.reduce((count, role) => count + role.count, 0)} assignments</p></div><span>{roles.length}</span></header><label className="permissions-role-search"><Search size={16}/><input type="search" value={roleSearch} onChange={(event) => setRoleSearch(event.target.value)} placeholder="Find a role or person" aria-label="Find a role or person"/></label><ul className="permissions-role-list">{visibleRoleRoster.map((role) => <RoleTreeItem key={role.id} role={role} depth={0} expandedRoles={expandedRoles} filterActive={Boolean(roleSearch)} selectedRoleId={selectedRole?.id} selectedUserId={selectedUserId} onToggle={(id) => setExpandedRoles((state) => ({ ...state, [id]: !state[id] }))} onSelectRole={changeRole} onSelectUser={selectUser}/>)}</ul>{!visibleRoleRoster.length && <p className="permissions-empty">No roles or assigned users match.</p>}</aside>
      <section className="permissions-editor"><button type="button" className="permissions-section-heading" aria-expanded={sectionOpen} onClick={() => setSectionOpen((open) => !open)}><span>{sectionOpen ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}<span><b>{section.label}</b><small>{section.modules.length} modules</small></span></span><span className="permissions-section-tag">{selectedUser ? selectedUser.name : selectedRole?.name}</span></button>{sectionOpen && <><div className={`permissions-target-note ${selectedUser ? "individual" : "role"}`}>{selectedUser ? <><div><b>{selectedUser.name}</b><span>{selectedRole?.name} · {organization?.name || "Organization"}</span></div><div><small>{selectedUser.detail || "Assigned user"}</small>{selectedUser.responsibility && <small>Responsibility: {selectedUser.responsibility}</small>}<small>Unchanged permissions inherit from {selectedRole?.name}.</small></div></> : <><div><b>{selectedRole?.name}</b><span>{selectedRole?.description || "Role permission defaults"}</span></div><div><small>{organization?.name || "Organization"} · {selectedRosterRole?.count || 0} assigned user{selectedRosterRole?.count === 1 ? "" : "s"}</small><small>Role defaults apply unless an individual override is saved.</small></div></>}</div><div className="permissions-matrix-tools"><label className="permissions-search"><Search size={16}/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search modules or actions" aria-label="Search modules or actions"/></label><div><button type="button" disabled={!canConfigure} onClick={() => setAll(true)}>Enable all</button><button type="button" disabled={!canConfigure} onClick={() => setAll(false)}>Disable all</button></div></div><div className="permissions-table-wrap"><table className={`permissions-matrix ${selectedUser ? "individual-matrix" : ""}`}><thead><tr><th>Module / Tab</th><th>Actions</th></tr></thead><tbody>{filteredModules.map((item) => <tr key={item.id}><th scope="row"><span>{item.label}</span><small>{item.permissions.filter(({ key }) => currentPermissions[key]).length} of {item.permissions.length} enabled</small></th><td><div className="permissions-action-list">{item.permissions.map((permission) => { const overridden = Boolean(selectedUser && Object.prototype.hasOwnProperty.call(currentUserOverrides, permission.key)); return <label key={permission.key} className={`permissions-action ${overridden ? "permission-overridden" : ""}`}><input type="checkbox" checked={Boolean(currentPermissions[permission.key])} disabled={!canConfigure} onChange={(event) => setOne(permission.key, event.target.checked)} aria-label={`${permission.label} for ${item.label}${selectedUser ? ` for ${selectedUser.name}` : ""}`}/><span>{actionName(permission.key)}</span>{selectedUser && <small className={`permission-source ${overridden ? "overridden" : "inherited"}`}>{overridden ? "Overridden" : "Inherited"}</small>}{selectedUser && overridden && <button type="button" className="permission-reset-one" disabled={!canReset} onClick={() => resetOne(permission.key)} aria-label={`Reset ${permission.label} for ${item.label} to role default`}>Reset</button>}</label>; })}</div></td></tr>)}</tbody></table>{!filteredModules.length && <p className="permissions-empty">No modules or actions match your search.</p>}</div></>}
        <footer className="permissions-actions"><span>{userHasDraft ? "Unsaved individual changes" : draftMatches ? "Unsaved role changes" : selectedUser ? canConfigure ? "Individual changes saved" : "Read-only permissions view" : canConfigure ? "All changes saved" : "Read-only permissions view"}</span><button type="button" onClick={reset} disabled={!organization || !canReset}><RotateCcw size={14}/>{selectedUser ? "Reset user overrides" : "Reset to default"}</button><button type="button" className="permissions-save" onClick={save} disabled={!organization || !canConfigure}><Check size={15}/> Save changes</button></footer>
      </section>
    </div>
    <p className="permissions-demo-note"><LockKeyhole size={14}/> Frontend permission controls are for application UI access only and do not replace backend authorization.</p>
  </main>;
}
