import React, { useMemo, useState } from "react";
import { Building2, Check, LockKeyhole, Search, ShieldCheck, RotateCcw } from "lucide-react";
import { SYSTEM_ROLES } from "./RolesStart";
import { usePermissionSystem, PERMISSION_SECTIONS, getDefaultPermissionKeys, readOrganizationPermissions, getRolesForOrganization } from "./permissionSystem";
import "./PermissionsPage.css";

const BUILT_IN_ROLES = SYSTEM_ROLES.map((role) => ({ id: role.id, name: role.name }));
const roleIdForName = (name) => ({ "Org Admin": "system-org", "Organization Admin": "system-org", "Super Admin": "system-super", Manager: "system-manager", Employee: "system-employee" }[name] || "");

export default function PermissionsPage() {
  const { organization, organizations, setActiveOrganization, roleName, saveRolePermissions, resetRolePermissions, hasPermission } = usePermissionSystem();
  const canConfigure = hasPermission("permissions.configure");
  const canReset = hasPermission("permissions.reset");
  const [selectedRoleId, setSelectedRoleId] = useState(() => roleIdForName(roleName) || "system-org");
  const [selectedSectionId, setSelectedSectionId] = useState(PERMISSION_SECTIONS[0].id);
  const [selectedModuleId, setSelectedModuleId] = useState(PERMISSION_SECTIONS[0].modules[0].id);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const roles = useMemo(() => [
    ...BUILT_IN_ROLES,
    ...getRolesForOrganization(organization).map((role) => ({ id: role.id, name: role.name })),
  ], [organization]);
  const selectedRole = roles.find((role) => role.id === selectedRoleId) || roles[0];
  const stored = readOrganizationPermissions(organization);
  const roleOverrides = stored[selectedRole?.id];
  const defaults = getDefaultPermissionKeys(selectedRole?.name);
  const currentPermissions = draft?.roleId === selectedRole?.id
    ? draft.values
    : Object.fromEntries(PERMISSION_SECTIONS.flatMap((section) => section.modules).flatMap((module) => module.permissions.map(({ key }) => [key, roleOverrides && Object.prototype.hasOwnProperty.call(roleOverrides, key) ? roleOverrides[key] === true : defaults.includes(key)])));
  const section = PERMISSION_SECTIONS.find((item) => item.id === selectedSectionId) || PERMISSION_SECTIONS[0];
  const module = section.modules.find((item) => item.id === selectedModuleId) || section.modules[0];
  const visiblePermissions = module.permissions.filter((item) => `${item.label} ${item.key}`.toLowerCase().includes(search.trim().toLowerCase()));
  const grantedCount = module.permissions.filter(({ key }) => currentPermissions[key]).length;
  const customized = Boolean(roleOverrides);

  const changeRole = (roleId) => { setSelectedRoleId(roleId); setDraft(null); setSearch(""); };
  const changeSection = (sectionId) => {
    const nextSection = PERMISSION_SECTIONS.find((item) => item.id === sectionId);
    setSelectedSectionId(sectionId);
    setSelectedModuleId(nextSection.modules[0].id);
    setSearch("");
  };
  const setOne = (key, enabled) => { if (canConfigure) setDraft({ roleId: selectedRole.id, values: { ...currentPermissions, [key]: enabled } }); };
  const setAll = (enabled) => {
    if (!canConfigure || !window.confirm(`${enabled ? "Enable" : "Disable"} all ${module.permissions.length} permissions for ${module.label}?`)) return;
    setDraft({ roleId: selectedRole.id, values: { ...currentPermissions, ...Object.fromEntries(module.permissions.map(({ key }) => [key, enabled])) } });
  };
  const save = () => {
    if (!canConfigure) return;
    saveRolePermissions(selectedRole.id, currentPermissions);
    setDraft(null);
    setNotice(`Permissions saved for ${selectedRole.name} in ${organization?.name || "the selected organization"}.`);
  };
  const reset = () => {
    if (!canReset || !window.confirm(`Reset ${selectedRole.name} to its default permissions for this organization?`)) return;
    resetRolePermissions(selectedRole.id);
    setDraft(null);
    setNotice(`Default permissions restored for ${selectedRole.name}.`);
  };

  return <main className="permissions-page">
    <header className="permissions-heading"><div><div className="permissions-breadcrumb">Organization &amp; People <span>/</span> Permissions</div><div className="permissions-title"><span><ShieldCheck size={20}/></span><div><h1>Permissions</h1><p>Configure section and action access by organization and role.</p></div></div></div></header>
    <section className="permissions-context"><span><Building2 size={17}/></span><div><small>ORGANIZATION</small><b>{organization?.name || "No organization selected"}</b></div><label>Organization<select value={organization ? String(organization.id || organization.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) : ""} onChange={(event) => { setActiveOrganization(event.target.value); setDraft(null); }} aria-label="Select organization">{organizations.map((item) => <option key={item.id || item.name} value={String(item.id || item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))}>{item.name}</option>)}</select></label></section>
    {!organization && <div className="permissions-notice"><LockKeyhole size={16}/>Create or select an organization before configuring permissions.</div>}
    {notice && <div className="permissions-feedback" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
    <div className="permissions-toolbar"><label>Role<select value={selectedRole?.id || ""} onChange={(event) => changeRole(event.target.value)}>{roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Main section<select value={selectedSectionId} onChange={(event) => changeSection(event.target.value)}>{PERMISSION_SECTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><div className="permissions-state"><span className={customized ? "customized" : "default"}>{customized ? "Customized" : "Default"}</span><small>Current configuration</small></div></div>
    <div className="permissions-manager">
      <aside className="permissions-module-list"><h2>{section.label}</h2><p>Choose a module to manage its access.</p>{section.modules.map((item) => <button type="button" key={item.id} className={item.id === module.id ? "selected" : ""} onClick={() => { setSelectedModuleId(item.id); setSearch(""); }}><span>{item.label}</span><small>{item.permissions.filter(({ key }) => currentPermissions[key]).length}/{item.permissions.length} granted</small></button>)}</aside>
      <section className="permissions-editor"><header className="permissions-editor-heading"><div><h2>{module.label}</h2><p>Grant each operation independently for {selectedRole?.name}.</p></div><span className="permissions-module-badge">{grantedCount} granted</span></header>
        <div className="permissions-summary"><span><b>{grantedCount}</b> Granted</span><span><b>{module.permissions.length - grantedCount}</b> Not granted</span><span>{customized ? "Customized" : "Default"}</span><div><button type="button" disabled={!canConfigure} onClick={() => setAll(true)}>Enable all</button><button type="button" disabled={!canConfigure} onClick={() => setAll(false)}>Disable all</button></div></div>
        <label className="permissions-search"><Search size={15}/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search permissions..." aria-label="Search permissions"/></label>
        <div className="permissions-list">{visiblePermissions.map((item) => { const isDefault = defaults.includes(item.key); const enabled = Boolean(currentPermissions[item.key]); const isChanged = roleOverrides && Object.prototype.hasOwnProperty.call(roleOverrides, item.key) ? enabled !== isDefault : false; return <label className="permissions-row" key={item.key}><span><b>{item.label}</b><small>{item.key}</small></span><span className={`permission-status ${isChanged ? "customized" : "default"}`}>{isChanged ? "Customized" : "Default"}</span><span className={`permission-status ${enabled ? "granted" : "denied"}`}>{enabled ? "Granted" : "Not granted"}</span><input type="checkbox" checked={enabled} disabled={!canConfigure} onChange={(event) => setOne(item.key, event.target.checked)} aria-label={`${item.label} permission`}/></label>; })}{!visiblePermissions.length && <p className="permissions-empty">No permissions match your search.</p>}</div>
        <footer className="permissions-actions"><span>{draft?.roleId === selectedRole?.id ? "Unsaved changes" : canConfigure ? "All changes saved" : "Read-only permissions view"}</span><button type="button" onClick={reset} disabled={!organization || !canReset}><RotateCcw size={14}/> Reset to default</button><button type="button" className="permissions-save" onClick={save} disabled={!organization || !canConfigure}><Check size={15}/> Save changes</button></footer>
      </section>
    </div>
    <p className="permissions-demo-note"><LockKeyhole size={14}/> Frontend permission controls are for application UI access only and do not replace backend authorization.</p>
  </main>;
}
