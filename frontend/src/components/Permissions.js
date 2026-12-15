import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Building2, CalendarDays, Check, ChevronDown, ChevronRight, ClipboardList, FileText, Search, Settings, ShieldCheck, UserCog, Users, Briefcase, Clock3, Wallet, Target, Globe2, UserPlus, UserMinus, BarChart3, X } from "lucide-react";
import { assignmentsToPeople, useAssignments, useOrganizations, useUsers } from "./Orgstore";
import { getRolesForOrganization, usePermissionSystem } from "./permissionSystem";
import { PERMISSION_MODULES, PERMISSION_KEYS_BY_MODULE } from "./permissionCatalog";
import "./Permissions.css";

const STORAGE_KEY = "lernevo:permissions-assignments:v2";
const ICONS = { organizations: Building2, users: Users, user_assignments: UserCog, job_codes: Briefcase, scheduler: Clock3, timesheets: CalendarDays, leave: ClipboardList, payslips: Wallet, compliance_documents: FileText, performance: ShieldCheck, goals: Target, job_portal: Globe2, onboarding: UserPlus, offboarding: UserMinus, hr_reports: BarChart3, settings: Settings };
const personId = (person) => String(person.employeeId || person.employee_id || person.email || person.id || person.code || "").trim().toLowerCase();
const readSaved = () => { try { const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };
const ORGANIZATION_LABELS = { "GreenLeaf Wellness": "Green Leaf Wellness", "Acme Retail": "Akme Retail" };
const organizationLabel = (name) => ORGANIZATION_LABELS[name] || name;
const teamKey = (person) => [person.organization, person.department, person.team].map((value) => String(value || "").trim().toLocaleLowerCase()).join("::");
const uniqueLabels = (values) => [...new Map(values.filter(Boolean).map((value) => [String(value).trim().toLocaleLowerCase(), String(value).trim()])).values()].sort((a, b) => a.localeCompare(b));
const DEPARTMENT_TEAMS = {
  Engineering: ["Frontend Development", "Backend Development", "Full Stack Development", "QA & Testing", "DevOps"],
  "Human Resources": ["Recruitment", "HR Operations", "Employee Relations"],
  Finance: ["Accounting", "Payroll", "Financial Planning"],
  Marketing: ["Digital Marketing", "Content Marketing", "Brand Management"],
  Sales: ["Business Development", "Inside Sales", "Account Management"],
  Operations: ["People Operations", "Business Operations", "Workplace Operations"],
  Design: ["UI Design", "UX Design", "Graphic Design"],
  "Product Management": ["Product Strategy", "Product Operations"],
  "Customer Support": ["Customer Experience", "Technical Support"],
  Administration: ["Office Administration", "Executive Support"],
};
const DEPARTMENTS = Object.keys(DEPARTMENT_TEAMS);
const SAMPLE_NAMES = ["Aarav Sharma", "Ananya Rao", "Dev Patel", "Isha Nair", "Kabir Mehta", "Mira Das", "Rohan Gupta", "Sara Thomas", "Nikhil Menon", "Tara Iyer", "Arjun Shah", "Leah Joseph", "Neil Kapoor", "Priya Sen", "Kiran Bose", "Zoya Khan", "Aditya Roy", "Nina Paul", "Rehan Ali", "Kavya Reddy", "Omar Fernandes", "Aditi Verma", "Vikram Sethi", "Diya Krishnan", "Manav Jain", "Riya Chawla", "Samar Gill", "Meera Kapoor", "Ibrahim Khan", "Sana Mathew"];
const SAMPLE_ORGANIZATIONS = ["Lernevo Tech", "Green Wellness", "Green Leaf Wellness", "Northwind Logistics", "Akme Retail"];
const SAMPLE_ROLES = ["User", "Trainer", "Admin", "Super Admin", "HR Manager", "Manager"];
const SAMPLE_EMPLOYEES = SAMPLE_ORGANIZATIONS.flatMap((organization, organizationIndex) => Object.entries(DEPARTMENT_TEAMS).flatMap(([department, teams], departmentIndex) => teams.flatMap((team, teamIndex) => [0, 1, 2].map((memberIndex) => {
  const sequence = SAMPLE_ORGANIZATIONS.slice(0, organizationIndex).reduce((total, name) => total + Object.values(DEPARTMENT_TEAMS).reduce((sum, list) => sum + list.length * 3, 0), 0)
    + Object.entries(DEPARTMENT_TEAMS).slice(0, departmentIndex).reduce((total, [, list]) => total + list.length * 3, 0)
    + teams.slice(0, teamIndex).length * 3 + memberIndex;
  const employeeId = `EMP${String(sequence + 1).padStart(4, "0")}`;
  const nameIndex = memberIndex === 2 ? sequence - 2 : sequence;
  return { id: `permissions-demo-${sequence}`, code: employeeId, name: SAMPLE_NAMES[nameIndex % SAMPLE_NAMES.length], email: `demo.employee.${sequence + 1}@lernevo.example`, employeeId, department, team, organization, role: SAMPLE_ROLES[sequence % SAMPLE_ROLES.length] };
}))));

function IndeterminateCheckbox({ checked, mixed, ...props }) {
  const ref = useRef(null);
  React.useEffect(() => { if (ref.current) ref.current.indeterminate = mixed; }, [mixed]);
  return <input ref={ref} type="checkbox" checked={checked} {...props} />;
}

function TeamSelect({ value, teams, onChange }) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState(null);
  const controlRef = useRef(null);
  const menuRef = useRef(null);
  const openMenu = () => {
    if (!teams.length) return;
    const rect = controlRef.current.getBoundingClientRect();
    const below = Math.max(0, window.innerHeight - rect.bottom - 12);
    const above = Math.max(0, rect.top - 12);
    const desiredHeight = Math.min(280, teams.length * 38 + 8);
    const openAbove = below < Math.min(desiredHeight, 180) && above > below;
    const maxHeight = Math.max(1, Math.min(desiredHeight, openAbove ? above : below));
    const width = Math.min(rect.width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    setPlacement({ left, width, maxHeight, top: openAbove ? Math.max(12, rect.top - maxHeight - 6) : rect.bottom + 6 });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (!controlRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const close = (event) => { if (event.key === "Escape") setOpen(false); };
    const reposition = (event) => { if (!menuRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", close);
    document.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", close);
      document.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open]);

  return <>
    <button ref={controlRef} type="button" className="iam-team-trigger" aria-label="Team" aria-haspopup="listbox" aria-expanded={open} disabled={!teams.length} onClick={() => open ? setOpen(false) : openMenu()}>
      <span>{value || "All Teams"}</span><ChevronDown size={15}/>
    </button>
    {open && placement && <div ref={menuRef} className="iam-team-menu" role="listbox" aria-label="Team options" style={{ left: placement.left, top: placement.top, width: placement.width, maxHeight: placement.maxHeight }}>
      <button type="button" role="option" aria-selected={!value} className={`iam-team-option ${!value ? "selected" : ""}`} onClick={() => { onChange(""); setOpen(false); }}>All Teams</button>
      {teams.map((team) => <button type="button" role="option" aria-selected={value === team} className={`iam-team-option ${value === team ? "selected" : ""}`} key={team} onClick={() => { onChange(team); setOpen(false); }}>{team}</button>)}
    </div>}
  </>;
}

function PermissionSidebar({ moduleKey, permissions, onSelectModule }) {
  return <aside className="iam-sidebar" aria-label="Permission modules">
    {[{ id: "organization-people", label: "Organization and People" }, { id: "hr-operations", label: "HR Operations" }].map((section) => <section className="iam-nav-section" key={section.id}>
      <h2>{section.label}</h2>
      {PERMISSION_MODULES.filter((module) => module.section === section.id).map((module) => {
        const Icon = ICONS[module.key];
        const hasPermissions = permissions.some((key) => (PERMISSION_KEYS_BY_MODULE[module.key] || []).includes(key));
        return <button key={module.key} type="button" className={`iam-nav-item ${module.label === "Compliance Documents" ? "iam-nav-item-compliance-documents" : ""} ${moduleKey === module.key ? "active" : ""}`} onClick={() => onSelectModule(module.key)}><Icon size={17}/><span>{module.label}</span>{hasPermissions && <i aria-label="Permissions selected"/>}</button>;
      })}
    </section>)}
  </aside>;
}

export default function Permissions() {
  const [organizations] = useOrganizations();
  const [users] = useUsers();
  const [assignments] = useAssignments();
  const { organization, assignPeoplePermissions } = usePermissionSystem();
  const people = useMemo(() => {
    const fromUsers = users.map((user) => ({ ...user, employeeId: user.employeeId || user.employee_id || user.code || `EMP${String(user.id || "").padStart(3, "0")}`, department: user.department || "Unassigned", team: user.team || user.teamName || "", organization: user.organization || "", role: user.role || user.designation || "" }));
    const known = new Set(fromUsers.map(personId));
    const fromAssignments = assignmentsToPeople(assignments, organizations).filter((person) => {
      const id = personId(person);
      if (known.has(id)) return false;
      known.add(id);
      return true;
    }).map((person) => ({ ...person, employeeId: person.employeeId || `EMP${String(person.assignmentId).padStart(3, "0")}`, department: person.dept || "Unassigned", team: person.teamName || person.team || "", organization: person.org || "", role: person.role || "" }));
    const existingIds = new Set([...fromUsers, ...fromAssignments].map(personId));
    const combined = [...fromUsers, ...fromAssignments, ...SAMPLE_EMPLOYEES.filter((person) => !existingIds.has(personId(person)))];
    return [...new Map(combined.map((person) => [personId(person), person])).values()];
  }, [users, assignments, organizations]);
  const [stage, setStage] = useState("people");
  const [isClosingConfigure, setIsClosingConfigure] = useState(false);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [team, setTeam] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [selectedPeople, setSelectedPeople] = useState([]);
  const [individualPeople, setIndividualPeople] = useState([]);
  const [selectedTeams, setSelectedTeams] = useState({});
  const [excludedFromTeams, setExcludedFromTeams] = useState({});
  const [moduleKey, setModuleKey] = useState("organizations");
  const [permissions, setPermissions] = useState([]);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [saved, setSaved] = useState(readSaved);
  const [success, setSuccess] = useState(false);

  const organizationsForFilter = uniqueLabels([...organizations.map((item) => organizationLabel(item.name)), ...SAMPLE_ORGANIZATIONS]);
  const departments = [...new Set([...DEPARTMENTS, ...people.map((person) => person.department).filter(Boolean)])].sort();
  const teams = uniqueLabels([...(DEPARTMENT_TEAMS[department] || Object.values(DEPARTMENT_TEAMS).flat()), ...people.filter((person) => !department || person.department === department).map((person) => person.team)]);
  const roles = uniqueLabels([...SAMPLE_ROLES, ...people.map((person) => person.role), ...organizations.flatMap((item) => getRolesForOrganization(item).map((role) => role.name))]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const hasFilters = Boolean(normalizedQuery || department || team || organizationFilter || roleFilter);
  const candidates = hasFilters ? people.filter((person) => {
    const searchable = [person.name, person.employeeId, person.code, organizationLabel(person.organization), person.department, person.team, person.role].join(" ").toLocaleLowerCase();
    const matchesName = !normalizedQuery || searchable.includes(normalizedQuery);
    const matchesDepartment = !department || person.department === department;
    const matchesTeam = !team || person.team === team;
    const matchesOrganization = !organizationFilter || organizationLabel(person.organization) === organizationFilter;
    const matchesRole = !roleFilter || person.role === roleFilter;
    return matchesName && matchesDepartment && matchesTeam && matchesOrganization && matchesRole;
  }) : [];
  const hierarchy = useMemo(() => {
    const orgs = new Map();
    candidates.forEach((person) => {
      const org = organizationLabel(person.organization) || "Unassigned organization";
      const dept = person.department || "Unassigned department";
      const name = person.team || "No team";
      if (!orgs.has(org)) orgs.set(org, new Map());
      const departmentsMap = orgs.get(org);
      if (!departmentsMap.has(dept)) departmentsMap.set(dept, new Map());
      const teamsMap = departmentsMap.get(dept);
      if (!teamsMap.has(name)) teamsMap.set(name, []);
      teamsMap.get(name).push(person);
    });
    return [...orgs].map(([name, departmentsMap]) => ({ name, departments: [...departmentsMap].map(([departmentName, teamsMap]) => ({ name: departmentName, teams: [...teamsMap].map(([teamName, members]) => { const key = teamKey(members[0]); return { name: teamName, members, allMembers: people.filter((person) => teamKey(person) === key), key }; }) })) }));
  }, [candidates, people]);
  const activeModule = PERMISSION_MODULES.find((module) => module.key === moduleKey);
  const selectedModules = PERMISSION_MODULES.filter((module) => (PERMISSION_KEYS_BY_MODULE[module.key] || []).some((key) => permissions.includes(key)));
  const togglePerson = (person) => {
    const id = personId(person);
    const isSelected = selectedPeople.some((item) => personId(item) === id);
    if (isSelected) {
      setIndividualPeople((current) => current.filter((item) => personId(item) !== id));
      setExcludedFromTeams((current) => Object.fromEntries(Object.entries(current).map(([key, ids]) => [key, ids.includes(id) ? ids : [...ids, id]])));
      setSelectedPeople((current) => current.filter((item) => personId(item) !== id));
    } else {
      setIndividualPeople((current) => current.some((item) => personId(item) === id) ? current : [...current, person]);
      setExcludedFromTeams((current) => Object.fromEntries(Object.entries(current).map(([key, ids]) => [key, ids.filter((value) => value !== id)])));
      setSelectedPeople((current) => current.some((item) => personId(item) === id) ? current : [...current, person]);
    }
  };
  const toggleTeam = (group) => {
    const members = group.allMembers || group.members;
    const ids = members.map(personId);
    const checkedCount = ids.filter((id) => selectedPeople.some((person) => personId(person) === id)).length;
    if (checkedCount === ids.length) {
      setSelectedTeams((current) => { const next = { ...current }; delete next[group.key]; return next; });
      setExcludedFromTeams((current) => { const next = { ...current }; delete next[group.key]; return next; });
      setSelectedPeople((current) => current.filter((person) => !ids.includes(personId(person)) || individualPeople.some((item) => personId(item) === personId(person)) || Object.entries(selectedTeams).some(([key, teamGroup]) => key !== group.key && (teamGroup.allMembers || teamGroup.members).some((member) => personId(member) === personId(person)) && !(excludedFromTeams[key] || []).includes(personId(person)))));
    } else {
      setSelectedTeams((current) => ({ ...current, [group.key]: group }));
      setExcludedFromTeams((current) => ({ ...current, [group.key]: [] }));
      setSelectedPeople((current) => [...current, ...members.filter((person) => !current.some((item) => personId(item) === personId(person)))]);
    }
  };
  const removeTeam = (key) => {
    const group = selectedTeams[key];
    if (!group) return;
    const ids = (group.allMembers || group.members).map(personId);
    setSelectedTeams((current) => { const next = { ...current }; delete next[key]; return next; });
    setExcludedFromTeams((current) => { const next = { ...current }; delete next[key]; return next; });
    setSelectedPeople((current) => current.filter((person) => {
      const id = personId(person);
      const selectedIndividually = individualPeople.some((item) => personId(item) === id);
      const selectedByAnotherTeam = Object.entries(selectedTeams).some(([otherKey, otherTeam]) => {
        if (otherKey === key || (excludedFromTeams[otherKey] || []).includes(id)) return false;
        return (otherTeam.allMembers || otherTeam.members).some((member) => personId(member) === id);
      });
      return !ids.includes(id) || selectedIndividually || selectedByAnotherTeam;
    }));
  };
  const clearSelection = () => { setSelectedPeople([]); setIndividualPeople([]); setSelectedTeams({}); setExcludedFromTeams({}); };
  const togglePermission = (key, checked) => setPermissions((current) => checked ? [...new Set([...current, key])] : current.filter((item) => item !== key));
  const toggleGroup = (group, checked) => {
    const keys = group.items.map((item) => item.key);
    setPermissions((current) => checked ? [...new Set([...current, ...keys])] : current.filter((key) => !keys.includes(key)));
  };
  const openSaved = (record) => {
    setSelectedPeople(record.people || []); setIndividualPeople(record.people || []); setSelectedTeams({}); setExcludedFromTeams({}); setPermissions(record.permissions || []); setModuleKey("organizations"); setStage("review"); setSuccess(false);
  };
  const confirm = () => {
    assignPeoplePermissions(selectedPeople, permissions);
    const record = { id: `${Date.now()}`, createdAt: new Date().toISOString(), organization: organization?.name || "All organizations", people: selectedPeople, permissions };
    const next = [record, ...saved.filter((item) => !item.people?.some((person) => selectedPeople.some((selected) => personId(selected) === personId(person))))];
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* local storage may be unavailable */ }
    setSaved(next); setSuccess(true);
  };
  const goToModule = (key) => { setModuleKey(key); if (stage !== "people") setStage("configure"); };
  const closeConfigure = () => {
    if (isClosingConfigure) return;
    setIsClosingConfigure(true);
    window.setTimeout(() => {
      setStage("people");
      setIsClosingConfigure(false);
    }, 420);
  };
  const clearFilters = () => { setQuery(""); setDepartment(""); setTeam(""); setOrganizationFilter(""); setRoleFilter(""); };
  const reset = () => { setStage("people"); clearSelection(); setPermissions([]); clearFilters(); setModuleKey("organizations"); setExpandedGroups({}); setSuccess(false); };

  return <main className={`iam-page ${stage === "people" ? "is-selecting-people" : ""}`}>
    <header className="iam-header"><div><span className="iam-kicker"><ShieldCheck size={15}/> ACCESS CONTROL</span><h1>Permissions</h1><p>Grant resource-level access to people across your organization.</p></div><div className="iam-header-filters"><label className="iam-header-filter">Organization<select aria-label="Filter by organization" value={organizationFilter} onChange={(event) => setOrganizationFilter(event.target.value)}><option value="">All Organizations</option>{organizationsForFilter.map((value) => <option key={value}>{value}</option>)}</select></label><label className="iam-header-filter">Role<select aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="">All Roles</option>{roles.map((value) => <option key={value}>{value}</option>)}</select></label></div></header>
    <div className={`iam-layout ${stage === "configure" ? "is-configure" : ""}`}>
      {(stage === "people" || stage === "configure") && <PermissionSidebar moduleKey={moduleKey} permissions={permissions} onSelectModule={goToModule}/>}
      <section className="iam-workspace">
        {(stage === "people" || stage === "configure") && <div className="iam-stage">
          <div className="iam-stage-heading"><div><span className="iam-step">STEP 1 OF 3</span><h2>Select people</h2><p>Choose one or more employees who will receive the access you configure.</p></div><span className="iam-step-count">01 <span>/ 03</span></span></div>
          <div className="iam-search-panel"><div className="iam-filters">
            <label className="iam-search-label">Search people<div className="iam-search"><Search size={17}/><input aria-label="Search employees, organization, department, team or role" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employees, organizations, teams…"/>{query && <button className="iam-clear-search" type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={15}/></button>}</div></label>
            <label>Department<select value={department} onChange={(event) => { setDepartment(event.target.value); setTeam(""); }}><option value="">All Departments</option>{departments.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>Team<TeamSelect value={team} teams={teams} onChange={setTeam}/></label>
          </div></div>
          {hasFilters && <div className="iam-results-bar"><span><b>{candidates.length}</b> {candidates.length === 1 ? "employee" : "employees"} {candidates.length === 1 ? "matches" : "match"} your filters</span><button className="iam-text-button" type="button" onClick={clearFilters}>Clear filters</button>{selectedPeople.length > 0 && <span>{selectedPeople.length} selected</span>}</div>}
          <div className={`iam-people-list ${hasFilters ? "has-results" : "is-empty"}`}>{!hasFilters ? <div className="iam-empty"><span className="iam-empty-icon"><Users size={23}/><Search size={14}/></span><b>Search to find people</b><span>Search for employees, departments or teams to get started.</span></div> : !candidates.length ? <div className="iam-empty"><span className="iam-empty-icon"><Search size={22}/></span><b>No employees found</b><span>Try adjusting your search or filters.</span></div> : hierarchy.map((org) => { const orgKey = `org:${org.name}`; const orgOpen = expandedGroups[orgKey] !== false; return <section className="iam-tree-org" key={org.name}><button type="button" className="iam-tree-heading iam-tree-org-heading" aria-expanded={orgOpen} onClick={() => setExpandedGroups((current) => ({ ...current, [orgKey]: !orgOpen }))}>{orgOpen ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}<Building2 size={15}/><b>{org.name}</b><small>{org.departments.reduce((sum, item) => sum + item.teams.reduce((n, teamGroup) => n + teamGroup.members.length, 0), 0)} matching</small></button>{orgOpen && org.departments.map((dept) => { const deptKey = `${orgKey}:dept:${dept.name}`; const deptOpen = expandedGroups[deptKey] !== false; return <section className="iam-tree-department" key={dept.name}><button type="button" className="iam-tree-heading iam-tree-dept-heading" aria-expanded={deptOpen} onClick={() => setExpandedGroups((current) => ({ ...current, [deptKey]: !deptOpen }))}>{deptOpen ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}<b>{dept.name}</b></button>{deptOpen && dept.teams.map((group) => { const total = group.allMembers.length; const count = group.allMembers.filter((person) => selectedPeople.some((item) => personId(item) === personId(person))).length; const isChecked = count === total && count > 0; const mixed = count > 0 && !isChecked; const groupKey = `${deptKey}:team:${group.key}`; const isOpen = expandedGroups[groupKey] !== false; return <section className="iam-tree-team" key={group.key}><div className="iam-tree-team-heading"><button type="button" className="iam-tree-expand" aria-label={`${isOpen ? "Collapse" : "Expand"} ${group.name}`} aria-expanded={isOpen} onClick={() => setExpandedGroups((current) => ({ ...current, [groupKey]: !isOpen }))}>{isOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button><IndeterminateCheckbox checked={isChecked} mixed={mixed} onChange={() => toggleTeam(group)} aria-label={`Select ${group.name}, ${total} employees`}/><button type="button" className="iam-tree-team-label" onClick={() => setExpandedGroups((current) => ({ ...current, [groupKey]: !isOpen }))}><b>{group.name}</b><small>{count}/{total} selected · {total} employees</small></button></div>{isOpen && group.members.map((person) => { const checked = selectedPeople.some((item) => personId(item) === personId(person)); return <label className={`iam-person ${checked ? "selected" : ""}`} key={personId(person)}><input type="checkbox" checked={checked} onChange={() => togglePerson(person)}/><span className="iam-avatar">{person.name?.split(/\s+/).map((word) => word[0]).slice(0, 2).join("").toUpperCase()}</span><span className="iam-person-main"><b>{person.name}</b><small>{person.employeeId || person.code} · {organizationLabel(person.organization)} · {person.department} · {person.team} · {person.role || "No role"}</small></span></label>; })}</section>; })}</section>; })}</section>; })}</div>
          <footer className="iam-footer">{!selectedPeople.length && <span>Select at least one person to continue</span>}<button className="iam-primary" disabled={!selectedPeople.length} onClick={() => setStage("configure")}>Next <ArrowRight size={16}/></button></footer>
        </div>}

        {stage === "configure" && <div className={`iam-drawer-backdrop ${isClosingConfigure ? "is-closing" : ""}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeConfigure(); }}>
          <section className={`iam-drawer ${isClosingConfigure ? "is-closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="iam-drawer-title">
          <header className="iam-drawer-header"><button className="iam-close" type="button" aria-label="Close Configure Access" onClick={closeConfigure}><X size={19}/></button></header>
          <div className="iam-drawer-body"><div className="iam-drawer-content">
          <div className="iam-stage-heading"><div><span className="iam-step iam-config-step">STEP 2 OF 3 · ACCESS CONFIGURATION</span><h2 id="iam-drawer-title">{activeModule?.label}</h2><p>Select the resource permissions to grant. Your choices stay in place as you move between modules.</p></div><span className="iam-step-count">{selectedPeople.length} <span>people</span></span></div>
          <section className="iam-config-main" aria-label="Resource permissions">
            <div className="iam-resource-heading"><div><span>RESOURCE PERMISSIONS</span><small>{activeModule?.groups.reduce((sum, group) => sum + group.items.length, 0) || 0} available permissions in this module</small></div><span>{(PERMISSION_KEYS_BY_MODULE[moduleKey] || []).filter((key) => permissions.includes(key)).length} selected</span></div>
            <div className="iam-groups">{activeModule?.groups.map((group) => {
              const keys = group.items.map((item) => item.key); const count = keys.filter((key) => permissions.includes(key)).length; const mixed = count > 0 && count < keys.length; const checked = keys.length > 0 && count === keys.length; const expanded = expandedGroups[`${moduleKey}:${group.id}`] !== false;
              return <article className="iam-group" key={group.id}><div className="iam-group-head"><button type="button" className="iam-expand" aria-label={`${expanded ? "Collapse" : "Expand"} ${group.label}`} onClick={() => setExpandedGroups((current) => ({ ...current, [`${moduleKey}:${group.id}`]: !expanded }))}>{expanded ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}</button><IndeterminateCheckbox checked={checked} mixed={mixed} onChange={(event) => toggleGroup(group, event.target.checked)} aria-label={`Select all ${group.label} permissions`}/><button type="button" className="iam-group-title" onClick={() => setExpandedGroups((current) => ({ ...current, [`${moduleKey}:${group.id}`]: !expanded }))}><b>{group.label}</b><small>{count} of {keys.length} permissions selected</small></button><span className={`iam-group-state ${checked ? "on" : mixed ? "mixed" : ""}`}>{checked ? "All selected" : mixed ? "Partially selected" : "No access"}</span></div>{expanded && <div className="iam-permission-list">{group.items.map((item) => <label className={`iam-permission ${permissions.includes(item.key) ? "selected" : ""}`} key={item.key}><span className="iam-nest"/><input type="checkbox" checked={permissions.includes(item.key)} onChange={(event) => togglePermission(item.key, event.target.checked)}/><span><b>{item.label}</b>{item.description && <small>{item.description}</small>}</span><code>{item.key}</code></label>)}</div>}</article>;
            })}</div>
          </section>
          <footer className="iam-footer"><span>{permissions.length} permissions · {selectedModules.length} modules</span><button className="iam-primary" disabled={!permissions.length} onClick={() => setStage("review")}>Select / Continue <ArrowRight size={16}/></button></footer>
          </div></div>
          </section>
        </div>}

        {stage === "review" && <div className="iam-preview-backdrop"><section className="iam-preview-modal" role="dialog" aria-modal="true" aria-labelledby="iam-preview-title"><div className="iam-stage">
          <div className="iam-stage-heading"><div><span className="iam-step">STEP 3 OF 3 · ACCESS PREVIEW</span><h2 id="iam-preview-title">Review access before granting</h2><p>Check the selected people, modules and exact permissions.</p></div><span className="iam-step-count">{permissions.length} <span>permissions</span></span></div>
          <section className="iam-review-section iam-review-people-section"><h3><span className="iam-review-heading-icon"><Users size={16}/></span>People receiving access<span className="iam-review-count">{selectedPeople.length}</span></h3><div className="iam-review-people">{selectedPeople.map((person) => <article className="iam-review-person" key={personId(person)}><span className="iam-avatar">{person.name?.split(/\s+/).map((word) => word[0]).slice(0, 2).join("").toUpperCase()}</span><div className="iam-review-person-content"><div className="iam-review-person-heading"><b>{person.name}</b><span className="iam-review-id">{person.employeeId || person.code}</span></div><div className="iam-review-context"><span><Building2 size={13}/>{person.organization || organization?.name || "All organizations"}</span><span><Briefcase size={13}/>{person.department || "Unassigned department"}</span><span><Users size={13}/>{person.team || "No team assigned"}</span></div></div></article>)}</div></section>
          <section className="iam-review-section iam-review-access-section"><h3><span className="iam-review-heading-icon"><ShieldCheck size={16}/></span>Access being granted<span className="iam-review-count">{permissions.length}</span></h3>{selectedModules.length ? selectedModules.map((module) => { const Icon = ICONS[module.key]; return <article className="iam-review-module" key={module.key}><h4><span className="iam-review-module-icon"><Icon size={16}/></span>{module.label}<span className="iam-review-module-count">{permissions.filter((key) => (PERMISSION_KEYS_BY_MODULE[module.key] || []).includes(key))} permissions</span></h4>{module.groups.filter((group) => group.items.some((item) => permissions.includes(item.key))).map((group) => <div className="iam-review-group" key={group.id}><b>{group.label}</b><ul>{group.items.filter((item) => permissions.includes(item.key)).map((item) => <li key={item.key}><span className="iam-review-permission-name"><Check size={14}/>{item.label}</span><code>{item.key}</code></li>)}</ul></div>)}</article>; }) : <p className="iam-no-access">No permissions selected. Return to configuration to grant access.</p>}</section>
          <footer className="iam-footer"><button className="iam-back" type="button" onClick={() => setStage("configure")}><ArrowLeft size={16}/> Back to Edit</button><span>{selectedPeople.length} people · {selectedModules.length} modules</span><button className="iam-primary" disabled={!selectedPeople.length || !permissions.length} onClick={confirm}>Confirm &amp; Grant Access <Check size={16}/></button></footer>
        </div>{success && <div className="iam-success-overlay"><section className="iam-success-dialog" role="alertdialog" aria-modal="true" aria-labelledby="iam-success-title"><span className="iam-success-dialog-icon" aria-hidden="true">✓</span><h2 id="iam-success-title">Access Granted Successfully!</h2><button type="button" className="iam-primary" onClick={reset}>OK</button></section></div>}</section></div>}

      </section>
    </div>
  </main>;
}
