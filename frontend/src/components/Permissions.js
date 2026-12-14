import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Briefcase, CalendarDays, Clock3, Wallet, FileText, Brain, Target, UserRoundPlus, UserRoundMinus,
  ShieldCheck, ChevronRight, ChevronDown, Plus, Check, Search, Download, X, Trash2, Undo2, AlertTriangle,
  Users, KeyRound, UserCog, Eye, SquarePen, BadgeCheck, FileDown, Lock, Info, UserCheck, LayoutGrid, Sparkles, UserRound, X as XIcon,
} from "lucide-react";
import { useOrganizations } from "./Orgstore";
import "./Permissions.css";
import { saveUserGrants, getTestUser, setTestUser } from "./permissionSystem";
import {
  getCatalog, accessLabel, accessTone, presetMap, toggleAccess, migrateAccessTypes, GENERIC_ACCESS, TONE_LABELS,
} from "./accessCatalog";

/* ------------------------------------------------------------------ */
/*  Static data                                                        */
/* ------------------------------------------------------------------ */
const RULES_KEY = "lv-permission-rules-v2";
const PEOPLE = ["Kumar", "Ravi", "Priya", "Surya", "Arun"];
// TEMP DEMO DATA, replace with the real teams from the API (team name -> member names)
const DEMO_TEAMS = {
  "IT Team": ["Kumar", "Arun"],
  "Support Team": ["Priya", "Surya"],
  "Development Team": ["Ravi", "Arun", "Kumar"],
};
const EMPLOYEES = ["Navin", "Priya", "Arun", "Kumar", "Ravi", "Surya"];
const DEMO_ORGANIZATIONS = ["Lernevo Technologies", "Lernevo Labs"];
const PERFORMED_BY = "thangajanani";
const EXPIRING_SOON_DAYS = 7;
const DEMO_SEED_ENABLED = true;

const TONE_ICONS = { view: Eye, edit: SquarePen, approve: BadgeCheck, data: FileDown, team: Users, delete: Lock };
const AREA_ICONS = { Building2, Users, UserCog, Briefcase, ShieldCheck, KeyRound };

// TEMP DEMO DATA, remove before connecting the API
const DEMO_ACTIVITY_LOG = [
  { id: "demo-log-1", timestamp: "2026-12-09T09:15:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Kumar", module: "Timesheet", resource: "All employees", accessTypes: ["view", "edit"], expiry: "2026-12-31" },
  { id: "demo-log-2", timestamp: "2026-12-08T14:40:00.000Z", action: "Updated", performedBy: "thangajanani", user: "Ravi", module: "Payslip", resource: "All Payslips", accessTypes: ["view", "edit"], expiry: null },
  { id: "demo-log-3", timestamp: "2026-12-07T11:20:00.000Z", action: "Revoked", performedBy: "thangajanani", user: "Priya", module: "Scheduler", resource: "All employees", accessTypes: ["edit"], expiry: null },
  { id: "demo-log-4", timestamp: "2026-12-06T16:05:00.000Z", action: "Restored", performedBy: "thangajanani", user: "Surya", module: "Timesheet", resource: "All Employees", accessTypes: ["view"], expiry: null },
  { id: "demo-log-5", timestamp: "2026-12-05T10:30:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Arun", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], expiry: "2026-12-20" },
];

const rule = (id, user, module, accessTypes, extra = {}) => ({
  id, user, module, accessTypes, employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null, ...extra,
});
const forEmployee = (employee) => ({ employeeScope: "specific employee", employee, applyTo: "only this employee" });

const SAMPLE_RULES = {
  "Organization & People": [
    rule("org-1", "Kumar", "Organization & People", presetMap("Organization & People")["Staff Editor"]),
    rule("org-2", "Priya", "Organization & People", presetMap("Organization & People").Viewer),
    rule("org-3", "Arun", "Organization & People", presetMap("Organization & People")["Roles Editor"]),
    rule("org-4", "Ravi", "Organization & People", presetMap("Organization & People")["Organization Editor"]),
  ],
  Timesheet: [
    rule("ts-1", "Kumar", "Timesheet", ["view", "edit", "delete"]),
    rule("ts-2", "Ravi", "Timesheet", ["edit"]),
    rule("ts-3", "Priya", "Timesheet", ["view"]),
    rule("ts-4", "Surya", "Timesheet", ["view"]),
    rule("ts-5", "Arun", "Timesheet", ["view"]),
  ],
  Payslip: [
    rule("ps-1", "Kumar", "Payslip", ["view"], forEmployee("Priya")),
    rule("ps-2", "Ravi", "Payslip", ["edit"], forEmployee("Priya")),
    rule("ps-3", "Arun", "Payslip", ["view"]),
    rule("ps-4", "Ravi", "Payslip", ["view"], { expiry: "2026-12-02" }),
  ],
  Scheduler: [
    rule("sc-1", "Kumar", "Scheduler", ["edit"]),
    rule("sc-2", "Priya", "Scheduler", ["view", "edit"]),
    rule("sc-3", "Ravi", "Scheduler", ["view"]),
      ],
};

const MODULE_CONFIG = [
  { key: "Organization & People", noun: "Organization", scopeKind: "organization", hasFields: false, fields: [], Icon: Building2, description: "Organizations, users and roles" },
  { key: "Timesheet", noun: "Timesheet", hasFields: false, fields: ["Clock In", "Clock Out", "Break Hours", "Working Hours", "Overtime", "Work Done / Notes", "Custom Fields", "Shift", "Status", "Date"], specificLabel: "Specific timesheet", specificOptions: (e) => [`${e}'s Timesheet`, `${e}'s Timesheet — Current period`], Icon: CalendarDays, description: "Entries, approvals and reports" },
  { key: "Payslip", noun: "Payslip", hasFields: true, fields: ["Basic Pay", "Allowances", "Overtime Pay", "Bonus", "Deductions", "Tax / PF", "Net Pay", "Bank Details", "Remarks"], specificLabel: "Specific payslip", specificOptions: (e) => [`${e}'s Payslip — Current month`, `${e}'s Payslip — Previous month`], Icon: Wallet, description: "Generate, edit and send payslips" },
  { key: "Scheduler", noun: "Schedule", hasFields: false, fields: [], Icon: Clock3, description: "Plans, teams and managers" },
  { key: "Leave & Permissions", noun: "Leave Request", hasFields: false, fields: [], Icon: CalendarDays, description: "Requests, approvals and holidays" },
  { key: "Complaints Document", noun: "Document", hasFields: false, fields: [], Icon: FileText, description: "Complaints and documents" },
  { key: "Performance Review", noun: "Performance Review", hasFields: false, fields: [], Icon: Brain, description: "Performance review access" },
  { key: "Goals Review", noun: "Goal", hasFields: false, fields: [], Icon: Target, description: "Goals review access" },
  { key: "Job Portal", noun: "Job Posting", hasFields: false, fields: [], Icon: Briefcase, description: "Job portal access" },
  { key: "Onboarding", noun: "Onboarding Record", hasFields: false, fields: [], Icon: UserRoundPlus, description: "New hires, documents and tasks" },
  { key: "Offboarding", noun: "Offboarding Record", hasFields: false, fields: [], Icon: UserRoundMinus, description: "Offboarding access" },
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const localDateString = (date = new Date()) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const formatDate = (value) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Never");
const daysUntil = (value) => (value ? Math.ceil((new Date(`${value}T00:00:00`) - new Date(`${localDateString()}T00:00:00`)) / 86400000) : null);
const isExpired = (r) => Boolean(r.expiry && r.expiry < localDateString());
const logTime = (timestamp) => {
  const d = new Date(timestamp);
  return `${d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
};
const migrateRules = (byModule) => Object.fromEntries(Object.entries(byModule).map(([k, list]) => [k, list.map((r) => ({ ...r, accessTypes: migrateAccessTypes(r.module, r.accessTypes) }))]));
const migrateLog = (entry) => ({ ...entry, accessTypes: migrateAccessTypes(entry.module, entry.accessTypes) });

const labelOf = (config, key) => getGroups(config).flatMap((g) => g.items).find((i) => i.key === key)?.label || accessLabel(config.key, key);

/** Groups of accesses for a module (modules without a catalog get View / Edit / Delete). */
function getGroups(config) {
  const catalog = getCatalog(config.key);
  if (catalog) return catalog.groups;
  const noun = config.noun.toLowerCase();
  return [{
    id: "general", label: "General access", tone: "view",
    items: GENERIC_ACCESS.map((item) => ({
      key: item.key, label: `${titleCase(item.key)} ${noun}s`, desc: item.desc,
      risk: item.key === "delete" ? "high" : "low", requires: item.key === "view" ? [] : ["view"],
    })),
  }];
}

function resourceFor(r, config) {
  if (r.employeeScope === "all") return config.scopeKind === "organization" ? "All organizations" : "All employees";
  if (config.scopeKind === "organization") return r.employee || "—";
  if (r.employeeScope === "specific timesheet" && r.timesheet) return r.timesheet;
  return `${r.employee}'s ${config.noun.toLowerCase()}`;
}
const fieldsText = (r, config) => (!config.hasFields ? "" : r.fieldMode === "all" ? "" : r.fields.join(", "));

const ruleSignature = (r) => [
  r.user, r.employeeScope, r.employeeScope === "all" ? "" : r.employee, r.employeeScope === "specific timesheet" ? r.timesheet : "",
  r.applyTo, r.applyTo === "custom group" ? r.group : "", r.fieldMode, r.fieldMode === "specific" ? [...r.fields].sort().join("|") : "", r.expiry || "",
].join("::");

function Chips({ list, tone }) {
  if (!list.length) return <span className="perm-chips-none">Nothing</span>;
  return <span className="perm-chips">{list.map((i) => <em key={i.key} className={`perm-chipx perm-chipx-${tone}`}>{i.label}</em>)}</span>;
}

const emptyGrant = (config) => ({
  users: [], employeeScope: "all", employee: "", timesheet: "",
  fieldMode: "all", fields: [], expiry: "",
});

const grantIsValid = (config, f) => Boolean(
  f.users.length
  && (f.employeeScope !== "specific employee" || f.employee)
  && (f.employeeScope !== "specific timesheet" || (f.employee && f.timesheet))
  && (!config.hasFields || f.fieldMode !== "specific" || f.fields.length)
  && (!f.expiry || f.expiry >= localDateString()),
);

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function Avatar({ name, small }) {
  const index = Math.max(0, PEOPLE.indexOf(name)) % 5;
  return <span className={`perm-avatar perm-avatar-${index}${small ? " perm-avatar-sm" : ""}`} title={name}>{name.charAt(0)}</span>;
}

function AvatarStack({ users, max = 4 }) {
  if (!users.length) return <span className="perm-nobody">Not given to anyone</span>;
  return (
    <span className="perm-stack">
      <span className="perm-stack-faces">{users.slice(0, max).map((u) => <Avatar key={u} name={u} small />)}</span>
      <span className="perm-stack-text">{users.slice(0, 2).join(", ")}{users.length > 2 ? ` +${users.length - 2}` : ""}</span>
    </span>
  );
}

/* One person at a time: pick, see what they have, change it, check, save */

function GiveWizard({ config, startKeys, startUser, startMode, rules, onClose, onGive, onGiveTeam }) {
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState(startMode || "person");
  const [team, setTeam] = useState("");
  const [user, setUser] = useState("");
  const [keys, setKeys] = useState([]);
  const [expiry, setExpiry] = useState("");
  const [find, setFind] = useState("");
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups = getGroups(config);
  const items = groups.flatMap((g) => g.items);
  const rowsOf = (u) => rules.filter((r) => r.user === u && !isExpired(r));
  const keysOf = (u) => items.map((i) => i.key).filter((k) => rowsOf(u).some((r) => r.accessTypes.includes(k)));
  const before = user ? keysOf(user) : [];
  const rows = rowsOf(user);
  const oldExpiry = rows.some((r) => !r.expiry) ? "" : rows[0]?.expiry || "";
  const added = items.filter((i) => keys.includes(i.key) && !before.includes(i.key));
  const removed = items.filter((i) => !keys.includes(i.key) && before.includes(i.key));
  const kept = items.filter((i) => keys.includes(i.key) && before.includes(i.key));
  const changed = added.length > 0 || removed.length > 0 || expiry !== oldExpiry;

  const pick = (u) => {
    const own = rowsOf(u);
    setUser(u);
    setKeys(startKeys.reduce((list, k) => toggleAccess(config.key, list, k, true), keysOf(u)));
    setExpiry(own.some((r) => !r.expiry) ? "" : own[0]?.expiry || "");
    setStep(2);
  };

  const pickTeam = (t) => {
    setTeam(t);
    setUser("");
    setKeys(startKeys.reduce((list, k) => toggleAccess(config.key, list, k, true), []));
    setExpiry("");
    setStep(2);
  };
  const isTeam = mode === "team";
  const who = isTeam ? team : user;
  const members = isTeam && team ? DEMO_TEAMS[team] || [] : [];

  useEffect(() => { if (startUser) pick(startUser); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = step === 2 || (step === 3 && changed && (!expiry || expiry >= localDateString()));
  const names = (list) => list.map((i) => i.label).join(", ") || "None";

  return (
    <div className="perm-overlay">
      <section className="perm-wiz" role="dialog" aria-modal="true" aria-label="Manage access">
        <header><div><h3>{who ? (isTeam ? `${team}: ${config.key} access` : `${user}'s ${config.key} access`) : `Manage ${config.key} access`}</h3><p>{[isTeam ? "Choose a team" : "Choose a person", "Switch on what they can do", "Check what changes, then save"][step - 1]}</p></div><button type="button" className="perm-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        <ol className="perm-steps">{["Who?", "What can they do?", "Check and save"].map((t, i) => <li key={t} className={step === i + 1 ? "on" : step > i + 1 ? "done" : ""}><i>{step > i + 1 ? <Check size={13} /> : i + 1}</i>{t}</li>)}</ol>
        <div className="perm-wiz-body">
          {step === 1 && <>
            <div className="perm-seg perm-wiz-mode" role="tablist" aria-label="Give access to">
              <button type="button" role="tab" aria-selected={!isTeam} className={!isTeam ? "perm-seg-on" : ""} onClick={() => setMode("person")}><UserRound size={14} />One person</button>
              <button type="button" role="tab" aria-selected={isTeam} className={isTeam ? "perm-seg-on" : ""} onClick={() => setMode("team")}><Users size={14} />A whole team</button>
            </div>
            {!isTeam && <>
              <p className="perm-wiz-lead">Pick one person. You can do the next person afterwards.</p>
              <div className="perm-wiz-tools"><label className="perm-search"><Search size={15} /><input type="search" placeholder="Search person…" value={find} onChange={(e) => setFind(e.target.value)} /></label></div>
              <div className="perm-wiz-list">{PEOPLE.filter((u) => u.toLowerCase().includes(find.trim().toLowerCase())).map((u) => {
                const n = keysOf(u).length;
                return <button type="button" key={u} className="perm-person-row" onClick={() => pick(u)}><Avatar name={u} /><span><b>{u}</b><small>{n ? `Can do ${n} of ${items.length} things` : "No access yet"}</small></span><ChevronRight size={16} /></button>;
              })}</div>
            </>}
            {isTeam && <>
              <p className="perm-wiz-lead">Pick a team. Everyone in that team gets the access you choose next. Their existing access stays as it is.</p>
              <div className="perm-wiz-list">{Object.entries(DEMO_TEAMS).map(([t, list]) => (
                <button type="button" key={t} className="perm-person-row perm-team-row" onClick={() => pickTeam(t)}>
                  <span className="perm-team-icon"><Users size={18} /></span>
                  <span><b>{t}</b><small>{list.length} {list.length === 1 ? "person" : "people"}: {list.join(", ")}</small></span>
                  <span className="perm-stack-faces">{list.slice(0, 4).map((u) => <Avatar key={u} name={u} small />)}</span>
                  <ChevronRight size={16} />
                </button>
              ))}</div>
            </>}
          </>}
          {step === 2 && <>
            <div className="perm-hint-box"><Info size={16} /><p>{isTeam ? <>Everyone in <b>{team}</b> ({members.join(", ")}) will get what you switch on. Nothing is taken away from anyone.</> : before.length ? <><b>{user}</b> can already do <b>{before.length} of {items.length}</b> things below. Switch things <b>on</b> to add, <b>off</b> to remove.</> : <><b>{user}</b> has no access yet. Switch on the things they need.</>}</p></div>
            <h4 className="perm-sub">Switch on what {isTeam ? team : user} needs <small>{keys.length} of {items.length} on</small></h4>
            {groups.map((g) => {
              const GIcon = AREA_ICONS[g.icon] || TONE_ICONS[g.tone] || Eye;
              const allOn = g.items.every((i) => keys.includes(i.key));
              return <fieldset key={g.id}>
                <legend><span className="perm-legend-title"><span className={`perm-tone-chip perm-tone-${g.tone}`}><GIcon size={14} /></span>{g.label}</span>
                  <button type="button" className="perm-linkbtn" onClick={() => setKeys((cur) => g.items.reduce((list, i) => toggleAccess(config.key, list, i.key, !allOn), cur))}>{allOn ? "Switch all off" : "Switch all on"}</button></legend>
                {g.items.map((i) => {
                  const on = keys.includes(i.key);
                  const had = before.includes(i.key);
                  return <label key={i.key} className={`perm-pick${on ? " on" : ""}`}><input type="checkbox" role="switch" checked={on} onChange={(e) => setKeys((cur) => toggleAccess(config.key, cur, i.key, e.target.checked))} /><span><b>{i.label}{i.risk === "high" && <em className="perm-sensitive">Sensitive</em>}</b><small>{i.desc}</small></span>{on !== had ? <em className={on ? "perm-tag add" : "perm-tag remove"}>{on ? "New" : "Removing"}</em> : <span />}</label>;
                })}
              </fieldset>;
            })}
          </>}
          {step === 3 && <>
            <div className="perm-sum-head">{isTeam ? <span className="perm-team-icon"><Users size={18} /></span> : <Avatar name={user} />}<div><b>{isTeam ? `${team} (${members.length} people)` : user}</b><small>{isTeam ? members.join(", ") : keys.length ? `${keys.length} of ${items.length} accesses on` : "Will have no access"}</small></div></div>
            {changed ? <div className="perm-result">
              <div className="yes"><h5><Plus size={14} />{isTeam ? "Everyone in the team gets" : "Gets these new accesses"}</h5><Chips list={added} tone="add" /></div>
              {!isTeam && <div className="no"><h5><Trash2 size={14} />Loses these accesses</h5><Chips list={removed} tone="remove" /></div>}
              {!isTeam && <div><h5><Check size={14} />Stays the same</h5><Chips list={kept} tone="keep" /></div>}
            </div> : <p className="perm-hint-box"><Info size={16} />Nothing has changed yet, so there is nothing to save. Go back and switch something.</p>}
            <label className="perm-label">Access ends on <span>(leave empty for no end date)</span><input type="date" min={localDateString()} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
          </>}
        </div>
        <footer>
          <span>{who ? `${keys.length} of ${items.length} switched on` : ""}</span>
          <button type="button" className="perm-btn perm-btn-ghost" onClick={() => (step === 1 ? onClose() : setStep(step - 1))}>{step === 1 ? "Cancel" : "Back"}</button>
          {step > 1 && <button type="button" className="perm-btn perm-btn-primary" disabled={!ready} onClick={() => (step === 2 ? setStep(3) : (isTeam ? onGiveTeam(members, keys, expiry) : onGive(user, keys, expiry)))}>{step === 2 ? "Next" : "Save"}</button>}
        </footer>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Right-hand panel: who has this access + give it to someone         */
/* ------------------------------------------------------------------ */
function EditAccess({ config, user, rows, onCancel, onSave }) {
  const [keys, setKeys] = useState(() => [...new Set(rows.flatMap((r) => r.accessTypes))]);
  const [expiry, setExpiry] = useState(() => (rows.some((r) => !r.expiry) ? "" : rows[0]?.expiry || ""));
  return (
    <div className="perm-edit">
      <b>Edit {user}'s {config.key} access</b>
      <div className="perm-fields">{getGroups(config).flatMap((g) => g.items).map((i) => (
        <label key={i.key}><input type="checkbox" checked={keys.includes(i.key)} onChange={(e) => setKeys((cur) => toggleAccess(config.key, cur, i.key, e.target.checked))} />{i.label}</label>
      ))}</div>
      <label className="perm-label">Expires on <span>(optional)</span><input type="date" min={localDateString()} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>
      <span className="perm-confirm-btns">
        <button type="button" className="perm-btn perm-btn-ghost perm-btn-sm" onClick={onCancel}>Cancel</button>
        <button type="button" className="perm-btn perm-btn-primary perm-btn-sm" onClick={() => onSave(keys, expiry)}>Save changes</button>
      </span>
    </div>
  );
}

function AccessPanel({ config, group, item, rules, onClose, onAdd, onRevoke, onEdit }) {
  const [editUser, setEditUser] = useState(null);
  const [confirmUser, setConfirmUser] = useState(null);
  const isOrg = config.scopeKind === "organization";

  const holders = rules.filter((r) => r.accessTypes.includes(item.key));
  const people = [...new Set(holders.map((r) => r.user))].map((user) => {
    const all = holders.filter((r) => r.user === user);
    const live = all.filter((r) => !isExpired(r));
    const list = live.length ? live : all;
    const expiry = list.some((r) => !r.expiry) ? null : list.map((r) => r.expiry).sort().pop();
    return { user, all, list, expiry, expired: !live.length };
  });
  const activeHolders = holders.filter((r) => !isExpired(r));
  const ownersOfAccess = new Set(activeHolders.map((r) => r.user));
  const autoAdded = toggleAccess(config.key, [], item.key, true).filter((key) => key !== item.key).map((key) => labelOf(config, key));
  const Icon = TONE_ICONS[group.tone] || Eye;
  return (
    <aside className="perm-panel" aria-label={`${item.label} access`}>
      <header className="perm-panel-head">
        <span className={`perm-tone-chip perm-tone-${accessTone(config.key, item.key)}`}><Icon size={16} /></span>
        <div>
          <small>{group.label}</small>
          <h3>{item.label}{item.risk === "high" && <em className="perm-sensitive">Sensitive</em>}</h3>
          <p>{item.desc}</p>
        </div>
        <button type="button" className="perm-icon-btn" aria-label="Close panel" onClick={onClose}><X size={18} /></button>
      </header>

      <div className="perm-panel-body">
      {autoAdded.length > 0 && <p className="perm-needs"><Info size={14} />Giving this also gives: <b>{autoAdded.join(", ")}</b></p>}

      <section className="perm-panel-section">
        <h4>Who has this access <span className="perm-count">{ownersOfAccess.size}</span></h4>
        {!holders.length && <div className="perm-empty-mini">Nobody has this access yet. Use the form below to give it.</div>}
        <ul className="perm-holders">
          {people.map(({ user, all, list, expiry, expired }) => {
            const left = daysUntil(expiry);
            const soon = !expired && left !== null && left <= EXPIRING_SOON_DAYS;
            const alsoRemoved = [...new Set(all.flatMap((r) => {
              const after = toggleAccess(config.key, r.accessTypes, item.key, false);
              return r.accessTypes.filter((k) => k !== item.key && !after.includes(k));
            }))].map((k) => labelOf(config, k));
            const whose = [...new Set(list.map((r) => (r.employeeScope !== "all" ? resourceFor(r, config) : isOrg ? "All organizations" : `All employees' ${config.noun.toLowerCase()}s`)))].join(", ");
            const fields = [...new Set(list.map((r) => fieldsText(r, config)).filter(Boolean))].join(", ");
            const confirming = confirmUser === user;
            return (
              <li key={user} className={`perm-holder${expired ? " perm-holder-expired" : ""}`}>
                <Avatar name={user} />
                <div className="perm-holder-copy">
                  <b>{user}{expired && <em className="perm-badge perm-badge-red">Expired</em>}{soon && <em className="perm-badge perm-badge-amber">{left === 0 ? "Expires today" : `Expires in ${left}d`}</em>}</b>
                  <small>{whose}{fields ? `, only ${fields}` : ""}</small>
                  <small>{expiry ? `${expired ? "Ended" : "Until"} ${formatDate(expiry)}` : "No end date"}</small>
                </div>
                {!confirming && <span className="perm-row-btns"><button type="button" className="perm-icon-btn" aria-label={`Edit ${user}`} title="Edit access" onClick={() => setEditUser(editUser === user ? null : user)}><SquarePen size={16} /></button><button type="button" className="perm-icon-btn perm-icon-danger" aria-label={`Remove from ${user}`} title="Remove this access" onClick={() => setConfirmUser(user)}><Trash2 size={16} /></button></span>}
                {editUser === user && <EditAccess config={config} user={user} rows={rules.filter((r) => r.user === user && !isExpired(r))} onCancel={() => setEditUser(null)} onSave={(keys, expiry) => { onEdit(user, keys, expiry); setEditUser(null); }} />}
                {confirming && <span className="perm-confirm">
                  <span>Remove <b>{item.label}</b> from {user}?{alsoRemoved.length > 0 && <> This also removes: {alsoRemoved.join(", ")}.</>}</span>
                  <span className="perm-confirm-btns">
                    <button type="button" className="perm-btn perm-btn-ghost perm-btn-sm" onClick={() => setConfirmUser(null)}>Cancel</button>
                    <button type="button" className="perm-btn perm-btn-danger perm-btn-sm" onClick={() => { onRevoke(all, item.key); setConfirmUser(null); }}>Remove</button>
                  </span>
                </span>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="perm-panel-section">
        <button type="button" className="perm-btn perm-btn-primary perm-btn-block" onClick={onAdd}><Plus size={16} />Give this access to someone</button>
      </section>
      </div>
    </aside>
  );
}


/* ------------------------------------------------------------------ */
/*  People view: one card per person, easiest way to understand access */
/* ------------------------------------------------------------------ */
function PeopleView({ config, groups, rules, query, onManage }) {
  const items = groups.flatMap((g) => g.items);
  const list = PEOPLE.filter((u) => !query || u.toLowerCase().includes(query)).map((user) => {
    const rows = rules.filter((r) => r.user === user && !isExpired(r));
    const keys = items.map((i) => i.key).filter((k) => rows.some((r) => r.accessTypes.includes(k)));
    const granted = items.filter((i) => keys.includes(i.key));
    const expiry = rows.length && !rows.some((r) => !r.expiry) ? rows.map((r) => r.expiry).sort().pop() : null;
    return { user, keys, granted, expiry, sensitive: granted.filter((i) => i.risk === "high").length };
  }).sort((a, b) => b.keys.length - a.keys.length);
  if (!list.length) return <div className="perm-empty"><Search size={18} />No person matches your search</div>;
  return (
    <div className="perm-people-grid">
      {list.map(({ user, keys, granted, expiry, sensitive }) => {
        const left = daysUntil(expiry);
        const pct = items.length ? Math.round((keys.length / items.length) * 100) : 0;
        return (
          <article key={user} className={`perm-pcard${keys.length ? "" : " perm-pcard-empty"}`}>
            <header>
              <Avatar name={user} />
              <div><b>{user}</b><small>{keys.length ? `Can do ${keys.length} of ${items.length} things` : "Cannot do anything here yet"}</small></div>
            </header>
            <span className="perm-meter" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
            <p className="perm-psum">{granted.length ? <>Can: {granted.slice(0, 3).map((i) => i.label.toLowerCase()).join(", ")}{granted.length > 3 ? <b> and {granted.length - 3} more</b> : ""}</> : "Press the button to choose what this person can do."}</p>
            <div className="perm-pflags">
              {sensitive > 0 && <em className="perm-badge perm-badge-red"><AlertTriangle size={11} /> {sensitive} sensitive</em>}
              {expiry ? <em className={`perm-badge ${left !== null && left <= EXPIRING_SOON_DAYS ? "perm-badge-amber" : "perm-badge-blue"}`}>Until {formatDate(expiry)}</em> : keys.length > 0 && <em className="perm-badge perm-badge-grey">No end date</em>}
            </div>
            <button type="button" className={`perm-btn ${keys.length ? "perm-btn-ghost" : "perm-btn-primary"} perm-btn-block`} onClick={() => onManage(user)}>{keys.length ? <><SquarePen size={15} />Change {user}'s access</> : <><Plus size={15} />Give {user} access</>}</button>
          </article>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Effective access (per user)                                        */
/* ------------------------------------------------------------------ */
function EffectiveView({ rules, onTest }) {
  const [user, setUser] = useState("");
  const modules = user ? MODULE_CONFIG.map((config) => {
    const entries = [];
    (rules[config.key] || []).filter((r) => r.user === user).forEach((r) => r.accessTypes.forEach((key) => entries.push({ r, key })));
    return { config, entries };
  }).filter((m) => m.entries.length) : [];
  const total = modules.reduce((n, m) => n + m.entries.length, 0);

  return (
    <div className="perm-tab-body">
      <div className="perm-label">Pick a user to see everything they can do</div>
      <div className="perm-people perm-people-wide">
        {PEOPLE.map((p) => <button type="button" key={p} className={`perm-person${user === p ? " perm-person-on" : ""}`} onClick={() => setUser(p)}><Avatar name={p} small />{p}</button>)}
      </div>
      {!user && <div className="perm-empty">Select a user above</div>}
      {user && !modules.length && <div className="perm-empty">{user} has no access yet</div>}
      {user && modules.length > 0 && <p className="perm-summary-line"><b>{user}</b> has <b>{total}</b> accesses across <b>{modules.length}</b> modules. <button type="button" className="perm-btn perm-btn-ghost perm-btn-sm" onClick={() => onTest(user)}>Test as {user}</button></p>}
      <div className="perm-eff-grid">
        {modules.map(({ config, entries }) => {
          const Icon = config.Icon;
          return (
            <section className="perm-eff-card" key={config.key}>
              <header><span className="perm-mod-icon"><Icon size={17} /></span><b>{config.key}</b><span className="perm-count">{entries.length}</span></header>
              {getGroups(config).map((group) => {
                const rows = entries.map((e) => ({ ...e, item: group.items.find((i) => i.key === e.key) })).filter((e) => e.item);
                if (!rows.length) return null;
                return (
                  <div className="perm-eff-group" key={group.id}>
                    <h5>{group.label}</h5>
                    <ul>{rows.map(({ r, item }) => {
                      const expired = isExpired(r);
                      return <li key={`${r.id}-${item.key}`} className={expired ? "perm-holder-expired" : ""}>
                        <i className={`perm-dot perm-dot-${accessTone(config.key, item.key)}`} />
                        <span><b>{item.label}</b><small>{resourceFor(r, config)}{fieldsText(r, config) ? ` · ${fieldsText(r, config)}` : ""}</small></span>
                        <em>{expired ? <span className="perm-badge perm-badge-red">Expired</span> : r.expiry ? `until ${formatDate(r.expiry)}` : ""}</em>
                      </li>;
                    })}</ul>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Access log                                                         */
/* ------------------------------------------------------------------ */
function LogView({ log }) {
  const [filters, setFilters] = useState({ search: "", action: "All", module: "All" });
  const rows = log.filter((e) => (filters.action === "All" || e.action === filters.action) && (filters.module === "All" || e.module === filters.module)
    && (!filters.search.trim() || `${e.user} ${e.resource}`.toLowerCase().includes(filters.search.trim().toLowerCase())));
  return (
    <div className="perm-tab-body">
      <div className="perm-toolbar">
        <label className="perm-search"><Search size={15} /><input type="search" placeholder="Search user or resource" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></label>
        <select aria-label="Action" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })}>{["All", "Granted", "Updated", "Revoked", "Restored"].map((a) => <option key={a} value={a}>{a === "All" ? "All actions" : a}</option>)}</select>
        <select aria-label="Module" value={filters.module} onChange={(e) => setFilters({ ...filters, module: e.target.value })}><option value="All">All modules</option>{MODULE_CONFIG.map((m) => <option key={m.key}>{m.key}</option>)}</select>
        <small className="perm-muted">{rows.length} of {log.length} entries</small>
      </div>
      {rows.length ? <div className="perm-table-wrap"><table className="perm-table">
        <thead><tr>{["Time", "Action", "User", "Module", "Resource", "Access", "By"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((e) => {
          const labels = e.accessTypes.map((k) => accessLabel(e.module, k));
          return <tr key={e.id}>
            <td>{logTime(e.timestamp)}</td>
            <td><span className={`perm-log perm-log-${e.action.toLowerCase()}`}>{e.action}</span></td>
            <td>{e.user}</td><td>{e.module}</td><td>{e.resource}</td>
            <td title={labels.join("\n")}>{labels.slice(0, 2).join(", ")}{labels.length > 2 ? ` +${labels.length - 2} more` : ""}{e.expiry && <small className="perm-muted"> · expires {formatDate(e.expiry)}</small>}</td>
            <td>{e.performedBy}</td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="perm-empty">{log.length ? "No entries match these filters" : "No activity yet"}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Permissions() {
  const [tab, setTab] = useState("Modules");
  const [moduleKey, setModuleKey] = useState("Timesheet");
  const [selectedKey, setSelectedKey] = useState(null);
  const [activeGroup, setActiveGroup] = useState("");
  const [wizard, setWizard] = useState(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("people");
  const [showHelp, setShowHelp] = useState(true);
    const [rules, setRules] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(RULES_KEY)); if (saved) return saved; } catch { /* use samples */ }
    return migrateRules(DEMO_SEED_ENABLED ? SAMPLE_RULES : { ...SAMPLE_RULES, Timesheet: [], Payslip: [], Scheduler: [] });
  });
  const [testing, setTesting] = useState(getTestUser);
  const testAs = (name) => { setTestUser(name); setTesting(name); };
  useEffect(() => {
    try { localStorage.setItem(RULES_KEY, JSON.stringify(rules)); } catch { /* unavailable */ }
    saveUserGrants(rules);
  }, [rules]);
  const [log, setLog] = useState(() => (DEMO_SEED_ENABLED ? DEMO_ACTIVITY_LOG.map(migrateLog) : []));
  const [toast, setToast] = useState(null);
  const [organizations] = useOrganizations();
  const orgNames = useMemo(() => {
    const names = (Array.isArray(organizations) ? organizations : []).map((o) => String(o?.name || "").trim()).filter(Boolean);
    return names.length ? names : DEMO_ORGANIZATIONS;
  }, [organizations]);

  const config = MODULE_CONFIG.find((m) => m.key === moduleKey);
  const groups = useMemo(() => getGroups(config), [config]);
  const moduleRules = rules[moduleKey] || [];
  const allItems = groups.flatMap((g) => g.items.map((item) => ({ item, group: g })));
  const selected = allItems.find(({ item }) => item.key === selectedKey) || null;

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setSelectedKey(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const holdersOf = (key) => [...new Set(moduleRules.filter((r) => r.accessTypes.includes(key) && !isExpired(r)).map((r) => r.user))];

  function logEntry(action, r, accessTypes) {
    return {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, timestamp: new Date().toISOString(), action, performedBy: PERFORMED_BY,
      user: r.user, module: r.module, resource: resourceFor(r, MODULE_CONFIG.find((m) => m.key === r.module)), accessTypes: [...accessTypes], expiry: r.expiry || null,
    };
  }

  function replaceAccess(user, keys, expiry) {
    const old = moduleRules.filter((r) => r.user === user);
    const next = { ...rule(`rule-${Date.now()}-${user}`, user, moduleKey, keys), expiry: expiry || null };
    setRules((current) => ({ ...current, [moduleKey]: [...current[moduleKey].filter((r) => r.user !== user), ...(keys.length ? [next] : [])] }));
    setLog((current) => [logEntry(keys.length ? "Updated" : "Revoked", keys.length ? next : old[0], keys.length ? keys : old.flatMap((r) => r.accessTypes)), ...current]);
    setToast({ message: `${user}'s access updated` });
  }

  function addToMany(users, keys, expiry, label) {
    const made = users.map((u) => {
      const old = moduleRules.filter((r) => r.user === u && !isExpired(r));
      const merged = [...new Set([...old.flatMap((r) => r.accessTypes), ...keys])];
      return { next: { ...rule(`rule-${Date.now()}-${u}`, u, moduleKey, merged), expiry: expiry || null } };
    });
    const set = new Set(users);
    setRules((current) => ({ ...current, [moduleKey]: [...current[moduleKey].filter((r) => !set.has(r.user)), ...made.map((m) => m.next)] }));
    setLog((current) => [...made.map((m) => logEntry("Granted", m.next, keys)), ...current]);
    setToast({ message: `Access given to ${users.length} ${users.length === 1 ? "person" : "people"} in ${label}` });
  }

  function revoke(targets, key) {
    const changes = targets.map((r) => {
      const after = toggleAccess(moduleKey, r.accessTypes, key, false);
      return { r, after, removed: r.accessTypes.filter((k) => !after.includes(k)) };
    });
    const byId = new Map(changes.map((c) => [c.r.id, c]));
    setRules((current) => ({
      ...current,
      [moduleKey]: current[moduleKey].flatMap((x) => {
        const c = byId.get(x.id);
        if (!c) return [x];
        return c.after.length ? [{ ...x, accessTypes: c.after }] : [];
      }),
    }));
    setLog((current) => [...changes.map((c) => logEntry("Revoked", c.r, c.removed)), ...current]);
    setToast({
      message: `Removed from ${targets[0].user}`,
      undo: () => {
        setRules((current) => ({
          ...current,
          [moduleKey]: [...current[moduleKey].filter((x) => !byId.has(x.id)), ...targets],
        }));
        setLog((current) => [...changes.map((c) => logEntry("Restored", c.r, c.removed)), ...current]);
        setToast(null);
      },
    });
  }

  function exportCsv() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Access", "Group", "User", "Scope", "Fields", "Expires"]];
    allItems.forEach(({ item, group }) => moduleRules.filter((r) => r.accessTypes.includes(item.key)).forEach((r) => rows.push([item.label, group.label, r.user, resourceFor(r, config), fieldsText(r, config) || "All", r.expiry ? formatDate(r.expiry) : "Never"])));
    const blob = new Blob([rows.map((row) => row.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${moduleKey.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-access.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  const q = search.trim().toLowerCase();
  const currentGroup = activeGroup === "all" || groups.some((g) => g.id === activeGroup) ? activeGroup : groups[0].id;
  const visibleGroups = groups.map((g) => ({
    group: g,
    items: g.items.filter((item) => !q || `${item.label} ${item.desc} ${g.label}`.toLowerCase().includes(q) || moduleRules.some((r) => r.accessTypes.includes(item.key) && r.user.toLowerCase().includes(q))),
  })).filter((g) => g.items.length && (q || currentGroup === "all" || g.group.id === currentGroup));

  const grantedCount = allItems.filter(({ item }) => holdersOf(item.key).length).length;
  const userCount = new Set(moduleRules.filter((r) => !isExpired(r)).map((r) => r.user)).size;

  function pickModule(key) { setActiveGroup(""); setModuleKey(key); setSelectedKey(null); setSearch(""); }

  return (
    <main className="perm-page">
      <header className="perm-top">
        <div className="perm-title"><span className="perm-shield"><ShieldCheck size={22} /></span><div><h1>Permissions</h1><p>Decide who can see and do what</p></div></div>
        <nav className="perm-tabs" aria-label="Permissions views">
          {["Modules", "Effective Access", "Access Logs"].map((t) => <button type="button" key={t} className={tab === t ? "perm-tab-on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}
        </nav>
      </header>

      {testing && <p className="perm-needs">Testing as <b>{testing}</b>. Timesheet and Scheduler now follow their access. <button type="button" className="perm-linkbtn" onClick={() => testAs("")}>Stop testing</button></p>}
      {tab === "Effective Access" && <EffectiveView rules={rules} onTest={testAs} />}
      {tab === "Access Logs" && <LogView log={log} />}

      {tab === "Modules" && (
        <div className={`perm-layout${selected ? " perm-layout-open" : ""}`}>

          <nav className="perm-rail" aria-label="Modules">
            <small>Modules</small>
            {MODULE_CONFIG.map((m) => {
              const Icon = m.Icon;
              const people = new Set((rules[m.key] || []).filter((r) => !isExpired(r)).map((r) => r.user)).size;
              return <button type="button" key={m.key} className={`perm-rail-item${m.key === moduleKey ? " perm-rail-on" : ""}`} onClick={() => pickModule(m.key)} aria-current={m.key === moduleKey ? "page" : undefined}>
                <span className="perm-mod-icon"><Icon size={17} /></span>
                <span className="perm-rail-copy"><b>{m.key}</b><small>{people ? `${people} ${people === 1 ? "user" : "users"} with access` : m.description}</small></span>
                <ChevronRight size={15} />
              </button>;
            })}
          </nav>

          <section className="perm-main">
            <header className="perm-main-head">
              <div className="perm-main-title"><span className="perm-mod-icon perm-mod-icon-lg"><config.Icon size={22} /></span><div><h2>{config.key}</h2><p>{config.description}</p></div></div>
              <button type="button" className="perm-btn perm-btn-primary" onClick={() => setWizard({ keys: [] })}><UserCheck size={16} />Give or change access</button>
              <button type="button" className="perm-btn perm-btn-ghost" onClick={() => setWizard({ keys: [], mode: "team" })}><Users size={15} />Give a team access</button>
              <button type="button" className="perm-btn perm-btn-ghost" onClick={exportCsv} disabled={!moduleRules.length}><Download size={15} />Export CSV</button>
            </header>

            {showHelp && <div className="perm-guide" role="note">
              <ol>
                <li><span className="perm-guide-n"><UserRound size={16} /></span><div><b>Pick a person</b><small>Choose who needs a change</small></div></li>
                <li><span className="perm-guide-n"><LayoutGrid size={16} /></span><div><b>Switch on what they can do</b><small>Tick only what is needed</small></div></li>
                <li><span className="perm-guide-n"><Check size={16} /></span><div><b>Review and save</b><small>You see exactly what changes</small></div></li>
              </ol>
              <button type="button" className="perm-icon-btn" aria-label="Hide help" onClick={() => setShowHelp(false)}><XIcon size={16} /></button>
            </div>}
            <div className="perm-viewbar">
              <div className="perm-seg" role="tablist" aria-label="How to look at access">
                <button type="button" role="tab" aria-selected={view === "people"} className={view === "people" ? "perm-seg-on" : ""} onClick={() => setView("people")}><Users size={14} />By person</button>
                <button type="button" role="tab" aria-selected={view === "access"} className={view === "access" ? "perm-seg-on" : ""} onClick={() => setView("access")}><LayoutGrid size={14} />By permission</button>
              </div>
              <label className="perm-search"><Search size={15} /><input type="search" placeholder={view === "people" ? "Search person…" : "Search access or user…"} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
              {!showHelp && <button type="button" className="perm-linkbtn" onClick={() => setShowHelp(true)}>How does this work?</button>}
            </div>
            {view === "people" && <PeopleView config={config} groups={groups} rules={moduleRules} query={q} onManage={(user) => setWizard({ keys: [], user })} />}

            {view === "access" && groups.length > 1 && !q && <div className="perm-gtabs" role="tablist" aria-label="Access groups">
              {groups.map((g) => {
                const GIcon = AREA_ICONS[g.icon] || TONE_ICONS[g.tone] || Eye;
                return <button type="button" role="tab" aria-selected={currentGroup === g.id} key={g.id} className={`perm-gtab${currentGroup === g.id ? " perm-gtab-on" : ""}`} onClick={() => setActiveGroup(g.id)}>
                  <span className={`perm-tone-chip perm-tone-${g.tone}`}><GIcon size={13} /></span>{g.label}<em>{g.items.length}</em>
                </button>;
              })}
              <button type="button" role="tab" aria-selected={currentGroup === "all"} className={`perm-gtab${currentGroup === "all" ? " perm-gtab-on" : ""}`} onClick={() => setActiveGroup("all")}>Show all<em>{allItems.length}</em></button>
            </div>}
            {view === "access" && <div className="perm-groups">
              {visibleGroups.map(({ group, items }) => {
                const Icon = AREA_ICONS[group.icon] || TONE_ICONS[group.tone] || Eye;
                return (
                  <section className="perm-group" key={group.id}>
                    <h3><span className={`perm-tone-chip perm-tone-${group.tone}`}><Icon size={14} /></span>{group.label}<small>{items.length} {items.length === 1 ? "access" : "accesses"}</small></h3>
                    <div className="perm-cards">
                      {items.map((item) => {
                        const holders = holdersOf(item.key);
                        const on = selectedKey === item.key;
                        const tone = accessTone(moduleKey, item.key);
                        return (
                          <div role="button" tabIndex={0} key={item.key} className={`perm-card perm-card-${tone}${item.risk === "high" ? " perm-card-risky" : ""}${on ? " perm-card-on" : ""}`} aria-pressed={on}
                            onClick={() => setSelectedKey(on ? null : item.key)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedKey(on ? null : item.key); } }}>
                            <span className="perm-card-top"><span className={`perm-tone-chip perm-tone-${tone}`}>{React.createElement(TONE_ICONS[tone] || Eye, { size: 14 })}</span><b>{item.label}</b>{item.risk === "high" && <span className="perm-risk" title="Sensitive action"><AlertTriangle size={14} /></span>}</span>
                            <span className="perm-card-desc">{item.desc}</span>
                            <span className="perm-card-foot"><AvatarStack users={holders} />
                              <button type="button" className="perm-give" onClick={(e) => { e.stopPropagation(); setWizard({ keys: [item.key] }); }}><Plus size={14} />Add person</button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              {!visibleGroups.length && <div className="perm-empty"><AlertTriangle size={20} />No access types match</div>}
            </div>}
            {view === "access" && <p className="perm-legend"><span><i className="perm-dot perm-dot-delete" />Sensitive = ⚠ icon</span>{Object.entries(TONE_LABELS).map(([tone, label]) => <span key={tone}><i className={`perm-dot perm-dot-${tone}`} />{label}</span>)}</p>}
          </section>

          {selected && <div className="perm-backdrop" onClick={() => setSelectedKey(null)} />}
          {selected && <AccessPanel key={`${moduleKey}:${selected.item.key}`} config={config} group={selected.group} item={selected.item} rules={moduleRules} onClose={() => setSelectedKey(null)} onAdd={() => { setWizard({ keys: [selected.item.key] }); setSelectedKey(null); }} onRevoke={revoke} onEdit={replaceAccess} />}
        </div>
      )}

      {wizard && <GiveWizard config={config} startKeys={wizard.keys} startUser={wizard.user} startMode={wizard.mode} rules={moduleRules} onClose={() => setWizard(null)} onGive={(user, keys, expiry) => { replaceAccess(user, keys, expiry); setWizard(null); }} onGiveTeam={(users, keys, expiry) => { addToMany(users, keys, expiry, Object.keys(DEMO_TEAMS).find((t) => DEMO_TEAMS[t] === users) || "the team"); setWizard(null); }} />}
      {toast && <div className="perm-toast" role="status" aria-live="polite"><span>{toast.message}</span>{toast.undo && <button type="button" onClick={toast.undo}><Undo2 size={15} />Undo</button>}</div>}
    </main>
  );
}