import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2, Briefcase, CalendarDays, Clock3, Wallet, FileText, Brain, Target, UserRoundPlus, UserRoundMinus,
  ShieldCheck, ChevronRight, ChevronDown, Plus, Check, Search, Download, X, Trash2, Undo2, AlertTriangle,
  Users, KeyRound, UserCog, Eye, SquarePen, BadgeCheck, FileDown, Lock, Info,
} from "lucide-react";
import { useOrganizations } from "./Orgstore";
import "./Permissions.css";
import {
  getCatalog, accessLabel, accessTone, presetMap, toggleAccess, migrateAccessTypes, GENERIC_ACCESS, TONE_LABELS,
} from "./accessCatalog";

/* ------------------------------------------------------------------ */
/*  Static data                                                        */
/* ------------------------------------------------------------------ */
const PEOPLE = ["Kumar", "Ravi", "Priya", "Surya", "Arun"];
const EMPLOYEES = ["Navin", "Priya", "Arun", "Kumar", "Ravi", "Surya"];
const DEMO_ORGANIZATIONS = ["Lernevo Technologies", "Lernevo Labs"];
const PERFORMED_BY = "thangajanani";
const EXPIRING_SOON_DAYS = 7;
const DEMO_SEED_ENABLED = true;

const TONE_ICONS = { view: Eye, edit: SquarePen, approve: BadgeCheck, data: FileDown, team: Users, delete: Lock };
const AREA_ICONS = { Building2, Users, UserCog, Briefcase, ShieldCheck, KeyRound };

// TEMP DEMO DATA, remove before connecting the API
const DEMO_ACTIVITY_LOG = [
  { id: "demo-log-1", timestamp: "2026-12-09T09:15:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Kumar", module: "Timesheet", resource: "Navin's Timesheet", accessTypes: ["view", "edit"], expiry: "2026-12-31" },
  { id: "demo-log-2", timestamp: "2026-12-08T14:40:00.000Z", action: "Updated", performedBy: "thangajanani", user: "Ravi", module: "Payslip", resource: "All Payslips", accessTypes: ["view", "edit"], expiry: null },
  { id: "demo-log-3", timestamp: "2026-12-07T11:20:00.000Z", action: "Revoked", performedBy: "thangajanani", user: "Priya", module: "Scheduler", resource: "Arun's Schedule", accessTypes: ["edit"], expiry: null },
  { id: "demo-log-4", timestamp: "2026-12-06T16:05:00.000Z", action: "Restored", performedBy: "thangajanani", user: "Surya", module: "Timesheet", resource: "All Employees", accessTypes: ["view"], expiry: null },
  { id: "demo-log-5", timestamp: "2026-12-05T10:30:00.000Z", action: "Granted", performedBy: "thangajanani", user: "Arun", module: "Scheduler", resource: "All Schedules", accessTypes: ["view"], expiry: "2026-12-20" },
];

const rule = (id, user, module, accessTypes, extra = {}) => ({
  id, user, module, accessTypes, employeeScope: "all", employee: "", timesheet: "", fieldMode: "all", fields: [], applyTo: "all employees", group: "", expiry: null, ...extra,
});
const forEmployee = (employee) => ({ employeeScope: "specific employee", employee, applyTo: "only this employee" });

const SAMPLE_RULES = {
  "Organization & People": [
    rule("org-1", "Kumar", "Organization & People", presetMap("Organization & People")["People Manager"]),
    rule("org-2", "Priya", "Organization & People", presetMap("Organization & People").Viewer),
    rule("org-3", "Arun", "Organization & People", presetMap("Organization & People")["Access Admin"]),
    rule("org-4", "Ravi", "Organization & People", presetMap("Organization & People")["Org Manager"]),
  ],
  Timesheet: [
    rule("ts-1", "Kumar", "Timesheet", ["view", "edit", "delete"], { ...forEmployee("Navin"), employeeScope: "specific timesheet", timesheet: "Navin's Timesheet" }),
    rule("ts-2", "Ravi", "Timesheet", ["edit"], { ...forEmployee("Navin"), fieldMode: "specific", fields: ["Working Hours"] }),
    rule("ts-3", "Priya", "Timesheet", ["view"], forEmployee("Navin")),
    rule("ts-4", "Surya", "Timesheet", ["view"]),
    rule("ts-5", "Kumar", "Timesheet", ["edit"], { ...forEmployee("Navin"), fieldMode: "specific", fields: ["Working Hours"], expiry: "2026-12-31" }),
    rule("ts-6", "Arun", "Timesheet", ["view"]),
  ],
  Payslip: [
    rule("ps-1", "Kumar", "Payslip", ["view"], forEmployee("Priya")),
    rule("ps-2", "Ravi", "Payslip", ["edit"], forEmployee("Priya")),
    rule("ps-3", "Arun", "Payslip", ["view"]),
    rule("ps-4", "Ravi", "Payslip", ["view"], { expiry: "2026-12-02" }),
  ],
  Scheduler: [
    rule("sc-1", "Kumar", "Scheduler", ["edit"], forEmployee("Arun")),
    rule("sc-2", "Priya", "Scheduler", ["view"], forEmployee("Arun")),
    rule("sc-3", "Ravi", "Scheduler", ["view"]),
    rule("sc-4", "Priya", "Scheduler", ["edit"]),
  ],
};

const MODULE_CONFIG = [
  { key: "Organization & People", noun: "Organization", scopeKind: "organization", hasFields: false, fields: [], Icon: Building2, description: "Organizations, users and roles" },
  { key: "Timesheet", noun: "Timesheet", hasFields: true, fields: ["Clock In", "Clock Out", "Break Hours", "Working Hours", "Overtime", "Work Done / Notes", "Custom Fields", "Shift", "Status", "Date"], specificLabel: "Specific timesheet", specificOptions: (e) => [`${e}'s Timesheet`, `${e}'s Timesheet — Current period`], Icon: CalendarDays, description: "Entries, approvals and reports" },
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
      <span className="perm-stack-text">{users.length === 1 ? users[0] : `${users.length} users`}{users.length > max ? ` (+${users.length - max})` : ""}</span>
    </span>
  );
}

function UserPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const list = PEOPLE.filter((p) => p.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (name) => onChange(value.includes(name) ? value.filter((u) => u !== name) : [...value, name]);
  return (
    <div className="perm-picker" ref={ref}>
      <button type="button" className={`perm-picker-btn${open ? " perm-picker-open" : ""}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={value.length ? "" : "perm-picker-ph"}>{value.length ? `${value.length} ${value.length === 1 ? "employee" : "employees"} selected` : "Select employee"}</span>
        <ChevronDown size={16} className={open ? "perm-rot" : ""} />
      </button>
      {open && (
        <div className="perm-picker-menu" role="listbox" aria-multiselectable="true">
          <label className="perm-picker-search"><Search size={14} /><input type="search" autoFocus placeholder="Search employee…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <ul>
            {list.map((name) => {
              const on = value.includes(name);
              return <li key={name}><button type="button" role="option" aria-selected={on} className={on ? "perm-opt perm-opt-on" : "perm-opt"} onClick={() => toggle(name)}>
                <span className="perm-opt-name">{name}</span>{on && <Check size={15} />}
              </button></li>;
            })}
            {!list.length && <li className="perm-picker-empty">No employee found</li>}
          </ul>
          <div className="perm-picker-foot">
            <button type="button" onClick={() => onChange([...new Set([...value, ...list])])}>Select all{q ? " shown" : ""}</button>
            <button type="button" onClick={() => onChange([])} disabled={!value.length}>Clear</button>
            <button type="button" className="perm-picker-done" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
      {value.length > 0 && (
        <div className="perm-chiprow perm-picked-users">
          {value.map((u) => <span key={u} className="perm-chip perm-chip-user">{u}<button type="button" aria-label={`Remove ${u}`} onClick={() => toggle(u)}><X size={12} /></button></span>)}
        </div>
      )}
    </div>
  );
}

function GrantFields({ config, form, set, orgNames }) {
  const [showMore, setShowMore] = useState(false);
  return (
    <>
        <UserPicker value={form.users} onChange={(users) => set({ users })} />

        <label className="perm-label">Expires on <span>(optional)</span>
          <input type="date" min={localDateString()} value={form.expiry} onChange={(e) => set({ expiry: e.target.value })} />
        </label>

        {config.hasFields && <>
          <button type="button" className="perm-more-toggle" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
            <ChevronDown size={15} className={showMore ? "perm-rot" : ""} />Limit to specific fields
          </button>
          {showMore && (
            <div className="perm-more">
              <div className="perm-seg">
                <button type="button" className={form.fieldMode === "all" ? "perm-seg-on" : ""} onClick={() => set({ fieldMode: "all", fields: [] })}>All fields</button>
                <button type="button" className={form.fieldMode === "specific" ? "perm-seg-on" : ""} onClick={() => set({ fieldMode: "specific" })}>Only some fields</button>
              </div>
              {form.fieldMode === "specific" && <div className="perm-fields">{config.fields.map((field) => (
                <label key={field}><input type="checkbox" checked={form.fields.includes(field)} onChange={(e) => set({ fields: e.target.checked ? [...form.fields, field] : form.fields.filter((x) => x !== field) })} />{field}</label>
              ))}</div>}
            </div>
          )}
        </>}
    </>
  );
}

function scopeSentenceFor(config, form) {
  const isOrg = config.scopeKind === "organization";
  return form.employeeScope === "all"
    ? (isOrg ? "all organizations" : `all employees' ${config.noun.toLowerCase()}s`)
    : form.employeeScope === "specific timesheet" ? (form.timesheet || "the selected item") : (form.employee ? (isOrg ? form.employee : `${form.employee}'s ${config.noun.toLowerCase()}`) : "the selected scope");
}

/* Give several accesses at once */
function GrantDialog({ config, keys, orgNames, onClose, onGrant }) {
  const [form, setForm] = useState(() => emptyGrant(config));
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const labels = keys.map((k) => labelOf(config, k));
  const sensitive = keys.filter((k) => getGroups(config).some((g) => g.items.some((i) => i.key === k && i.risk === "high"))).length;
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="perm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="perm-dialog" role="dialog" aria-modal="true" aria-label="Give access">
        <header className="perm-dialog-head">
          <div><h3>Give {keys.length} {keys.length === 1 ? "access" : "accesses"}</h3><p>{config.key}{sensitive > 0 && <span className="perm-warn"> · {sensitive} sensitive</span>}</p></div>
          <button type="button" className="perm-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="perm-dialog-body">
          <div className="perm-label">Accesses being given</div>
          <div className="perm-chiprow">{labels.map((l) => <span key={l} className="perm-chip">{l}</span>)}</div>
          <div className="perm-label">Give to</div>
          <GrantFields config={config} form={form} set={set} orgNames={orgNames} />
          <div className="perm-preview"><Check size={16} /><p><b>{form.users.length ? form.users.join(", ") : "Selected users"}</b> will get <b>{keys.length}</b> {keys.length === 1 ? "access" : "accesses"}.</p></div>
        </div>
        <footer className="perm-dialog-foot">
          <button type="button" className="perm-btn perm-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="perm-btn perm-btn-primary" disabled={!grantIsValid(config, form)} onClick={() => onGrant(form)}><Plus size={16} />Give access{form.users.length > 1 ? ` to ${form.users.length} users` : ""}</button>
        </footer>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Right-hand panel: who has this access + give it to someone         */
/* ------------------------------------------------------------------ */
function AccessPanel({ config, group, item, rules, orgNames, focusGrant, onClose, onGrant, onRevoke }) {
  const [form, setForm] = useState(() => emptyGrant(config));
  const grantRef = useRef(null);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!focusGrant) return undefined;
    grantRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 1600);
    return () => window.clearTimeout(t);
  }, [focusGrant]);
  const [confirmId, setConfirmId] = useState(null);
  const isOrg = config.scopeKind === "organization";
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const holders = rules.filter((r) => r.accessTypes.includes(item.key));
  const activeHolders = holders.filter((r) => !isExpired(r));
  const ownersOfAccess = new Set(activeHolders.map((r) => r.user));
  const alreadyHas = form.users.filter((u) => ownersOfAccess.has(u));
  const autoAdded = toggleAccess(config.key, [], item.key, true).filter((key) => key !== item.key).map((key) => labelOf(config, key));
  const Icon = TONE_ICONS[group.tone] || Eye;
  const valid = grantIsValid(config, form);

  const who = form.users.length ? form.users.join(", ") : "Selected users";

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

      {autoAdded.length > 0 && <p className="perm-needs"><Info size={14} />Giving this also gives: <b>{autoAdded.join(", ")}</b></p>}

      <section className="perm-panel-section">
        <h4>Who has this access <span className="perm-count">{ownersOfAccess.size}</span></h4>
        {!holders.length && <div className="perm-empty-mini">Nobody has this access yet. Use the form below to give it.</div>}
        <ul className="perm-holders">
          {holders.map((r) => {
            const expired = isExpired(r);
            const soon = !expired && daysUntil(r.expiry) !== null && daysUntil(r.expiry) <= EXPIRING_SOON_DAYS;
            const after = toggleAccess(config.key, r.accessTypes, item.key, false);
            const alsoRemoved = r.accessTypes.filter((k) => k !== item.key && !after.includes(k)).map((k) => labelOf(config, k));
            const confirming = confirmId === r.id;
            return (
              <li key={r.id} className={`perm-holder${expired ? " perm-holder-expired" : ""}`}>
                <Avatar name={r.user} />
                <div className="perm-holder-copy">
                  <b>{r.user}{expired && <em className="perm-badge perm-badge-red">Expired</em>}{soon && <em className="perm-badge perm-badge-amber">{daysUntil(r.expiry) === 0 ? "Expires today" : `Expires in ${daysUntil(r.expiry)}d`}</em>}</b>
                  <small>{[r.employeeScope === "all" ? "" : resourceFor(r, config), fieldsText(r, config), r.expiry && !expired ? `until ${formatDate(r.expiry)}` : ""].filter(Boolean).join(" · ") || "No restrictions"}</small>
                  {confirming && <span className="perm-confirm">
                    <span>Remove <b>{item.label}</b> from {r.user}?{alsoRemoved.length > 0 && <> This also removes: {alsoRemoved.join(", ")}.</>}</span>
                    <span className="perm-confirm-btns">
                      <button type="button" className="perm-btn perm-btn-ghost perm-btn-sm" onClick={() => setConfirmId(null)}>Cancel</button>
                      <button type="button" className="perm-btn perm-btn-danger perm-btn-sm" onClick={() => { onRevoke(r, item.key); setConfirmId(null); }}>Remove</button>
                    </span>
                  </span>}
                </div>
                {!confirming && <button type="button" className="perm-icon-btn perm-icon-danger" aria-label={`Remove from ${r.user}`} title="Remove this access" onClick={() => setConfirmId(r.id)}><Trash2 size={16} /></button>}
              </li>
            );
          })}
        </ul>
      </section>

      <section ref={grantRef} className={`perm-panel-section perm-grant${flash ? " perm-grant-flash" : ""}`}>
        <h4>Give this access to</h4>
        <p className="perm-hint">Pick the employees who should get this access.</p>

        <GrantFields config={config} form={form} set={set} orgNames={orgNames} />

        <div className="perm-preview">
          <Check size={16} />
          <p><b>{who}</b> will be able to <b>{item.label.toLowerCase()}</b>
            {autoAdded.length > 0 && <>, along with: {autoAdded.join(", ")}</>}.
            {alreadyHas.length > 0 && <span className="perm-warn"> {alreadyHas.join(", ")} already {alreadyHas.length === 1 ? "has" : "have"} this access.</span>}
          </p>
        </div>
        <button type="button" className="perm-btn perm-btn-primary perm-btn-block" disabled={!valid} onClick={() => { onGrant(item, form); setForm(emptyGrant(config)); }}>
          <Plus size={16} />Give access{form.users.length > 1 ? ` to ${form.users.length} users` : ""}
        </button>
      </section>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/*  Effective access (per user)                                        */
/* ------------------------------------------------------------------ */
function EffectiveView({ rules }) {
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
      {user && modules.length > 0 && <p className="perm-summary-line"><b>{user}</b> has <b>{total}</b> accesses across <b>{modules.length}</b> modules.</p>}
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
  const [focusGrant, setFocusGrant] = useState(0);
  const [picked, setPicked] = useState([]);
  const [activeGroup, setActiveGroup] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
    const [rules, setRules] = useState(() => migrateRules(DEMO_SEED_ENABLED ? SAMPLE_RULES : { ...SAMPLE_RULES, Timesheet: [], Payslip: [], Scheduler: [] }));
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

  function grant(selectedKeys, form, label) {
    let keys = [];
    selectedKeys.forEach((k) => { keys = toggleAccess(moduleKey, keys, k, true); });
    let list = [...moduleRules];
    const entries = [];
    let changed = 0;
    form.users.forEach((user) => {
      const base = { user, module: moduleKey, employeeScope: form.employeeScope, employee: form.employeeScope === "all" ? "" : form.employee, timesheet: form.employeeScope === "specific timesheet" ? form.timesheet : "", fieldMode: form.fieldMode, fields: form.fieldMode === "specific" ? [...form.fields] : [], applyTo: form.employeeScope === "all" ? "all employees" : "only this employee", group: "", expiry: form.expiry || null };
      const index = list.findIndex((r) => ruleSignature(r) === ruleSignature(base));
      if (index >= 0) {
        let types = list[index].accessTypes;
        keys.forEach((k) => { types = toggleAccess(moduleKey, types, k, true); });
        if (types.length === list[index].accessTypes.length) return;
        list[index] = { ...list[index], accessTypes: types };
        entries.push(logEntry("Updated", list[index], keys));
      } else {
        const created = { ...base, id: `rule-${Date.now()}-${user}`, accessTypes: keys };
        list = [...list, created];
        entries.push(logEntry("Granted", created, keys));
      }
      changed += 1;
    });
    setRules((current) => ({ ...current, [moduleKey]: list }));
    if (entries.length) setLog((current) => [...entries.reverse(), ...current]);
    setToast({ message: changed ? `${label} given to ${changed} ${changed === 1 ? "user" : "users"}` : "They already have this access" });
  }

  function revoke(r, key) {
    const after = toggleAccess(moduleKey, r.accessTypes, key, false);
    const removed = r.accessTypes.filter((k) => !after.includes(k));
    const index = moduleRules.findIndex((x) => x.id === r.id);
    setRules((current) => ({
      ...current,
      [moduleKey]: after.length ? current[moduleKey].map((x) => (x.id === r.id ? { ...x, accessTypes: after } : x)) : current[moduleKey].filter((x) => x.id !== r.id),
    }));
    setLog((current) => [logEntry("Revoked", r, removed), ...current]);
    setToast({
      message: `Removed from ${r.user}`,
      undo: () => {
        setRules((current) => {
          const list = [...(current[moduleKey] || [])];
          const at = list.findIndex((x) => x.id === r.id);
          if (at >= 0) list[at] = r; else list.splice(Math.max(0, Math.min(index, list.length)), 0, r);
          return { ...current, [moduleKey]: list };
        });
        setLog((current) => [logEntry("Restored", r, removed), ...current]);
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

  const g_all = (items) => (list) => items.every((i) => list.includes(i.key));
  function pickModule(key) { setActiveGroup(""); setPicked([]); setModuleKey(key); setSelectedKey(null); setSearch(""); }

  return (
    <main className="perm-page">
      <header className="perm-top">
        <div className="perm-title"><span className="perm-shield"><ShieldCheck size={22} /></span><div><h1>Permissions</h1><p>Pick a module, pick an access, and choose who gets it</p></div></div>
        <nav className="perm-tabs" aria-label="Permissions views">
          {["Modules", "Effective Access", "Access Logs"].map((t) => <button type="button" key={t} className={tab === t ? "perm-tab-on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}
        </nav>
      </header>

      {tab === "Effective Access" && <EffectiveView rules={rules} />}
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
              <div className="perm-main-title"><span className="perm-mod-icon perm-mod-icon-lg"><config.Icon size={22} /></span><div><h2>{config.key}</h2><p>{config.description}. Click an access to see who has it, or tick several and give them together.</p></div></div>
              <button type="button" className="perm-btn perm-btn-ghost" onClick={exportCsv} disabled={!moduleRules.length}><Download size={15} />Export CSV</button>
            </header>

            <div className="perm-stats">
              <div><b>{allItems.length}</b><small>Access types</small></div>
              <div><b>{grantedCount}</b><small>In use</small></div>
              <div><b>{userCount}</b><small>{userCount === 1 ? "User" : "Users"} with access</small></div>
            </div>

            <div className="perm-toolbar">
              <label className="perm-search"><Search size={15} /><input type="search" placeholder="Search access or user…" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            </div>

            {groups.length > 1 && !q && <div className="perm-gtabs" role="tablist" aria-label="Access groups">
              {groups.map((g) => {
                const GIcon = AREA_ICONS[g.icon] || TONE_ICONS[g.tone] || Eye;
                const pickedHere = g.items.filter((i) => picked.includes(i.key)).length;
                return <button type="button" role="tab" aria-selected={currentGroup === g.id} key={g.id} className={`perm-gtab${currentGroup === g.id ? " perm-gtab-on" : ""}`} onClick={() => setActiveGroup(g.id)}>
                  <span className={`perm-tone-chip perm-tone-${g.tone}`}><GIcon size={13} /></span>{g.label}<em>{pickedHere ? `${pickedHere}/${g.items.length}` : g.items.length}</em>
                </button>;
              })}
              <button type="button" role="tab" aria-selected={currentGroup === "all"} className={`perm-gtab${currentGroup === "all" ? " perm-gtab-on" : ""}`} onClick={() => setActiveGroup("all")}>Show all<em>{allItems.length}</em></button>
            </div>}
            <div className="perm-presets"><span>Quick select</span>
              {Object.entries(presetMap(moduleKey)).map(([name, keys]) => <button type="button" key={name} className="perm-preset" onClick={() => setPicked([...keys])}>{name}</button>)}
              {picked.length > 0 && <button type="button" className="perm-linkbtn" onClick={() => setPicked([])}>Clear</button>}
            </div>
            <div className="perm-groups">
              {visibleGroups.map(({ group, items }) => {
                const Icon = AREA_ICONS[group.icon] || TONE_ICONS[group.tone] || Eye;
                return (
                  <section className="perm-group" key={group.id}>
                    <h3><span className={`perm-tone-chip perm-tone-${group.tone}`}><Icon size={14} /></span>{group.label}<small>{items.length} {items.length === 1 ? "access" : "accesses"}</small>{(() => { const all = g_all(items); return <button type="button" className="perm-linkbtn" onClick={() => setPicked((cur) => { let next = cur; items.forEach((i) => { next = toggleAccess(moduleKey, next, i.key, !all(cur)); }); return next; })}>{all(picked) ? "Clear group" : "Select all"}</button>; })()}</h3>
                    <div className="perm-cards">
                      {items.map((item) => {
                        const holders = holdersOf(item.key);
                        const on = selectedKey === item.key;
                        const tone = accessTone(moduleKey, item.key);
                        return (
                          <div role="button" tabIndex={0} key={item.key} className={`perm-card perm-card-${tone}${item.risk === "high" ? " perm-card-risky" : ""}${on ? " perm-card-on" : ""}${picked.includes(item.key) ? " perm-card-picked" : ""}`} aria-pressed={on}
                            onClick={() => setSelectedKey(on ? null : item.key)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedKey(on ? null : item.key); } }}>
                            <span className="perm-card-top"><span className={`perm-tone-chip perm-tone-${tone}`}>{React.createElement(TONE_ICONS[tone] || Eye, { size: 14 })}</span><b>{item.label}</b>{item.risk === "high" && <span className="perm-risk" title="Sensitive action"><AlertTriangle size={14} /></span>}<input type="checkbox" className="perm-check" aria-label={`Select ${item.label}`} checked={picked.includes(item.key)} onClick={(e) => e.stopPropagation()} onChange={(e) => setPicked((cur) => toggleAccess(moduleKey, cur, item.key, e.target.checked))} /></span>
                            <span className="perm-card-desc">{item.desc}</span>
                            <span className="perm-card-foot"><AvatarStack users={holders} />
                              <button type="button" className="perm-give" onClick={(e) => { e.stopPropagation(); setSelectedKey(item.key); setFocusGrant((n) => n + 1); }}><Plus size={14} />Give access</button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              {!visibleGroups.length && <div className="perm-empty"><AlertTriangle size={20} />No access types match</div>}
            </div>
            <p className="perm-legend"><span><i className="perm-dot perm-dot-delete" />Sensitive = ⚠ icon</span>{Object.entries(TONE_LABELS).map(([tone, label]) => <span key={tone}><i className={`perm-dot perm-dot-${tone}`} />{label}</span>)}</p>
          </section>

          {selected && <div className="perm-backdrop" onClick={() => setSelectedKey(null)} />}
          {selected && <AccessPanel key={`${moduleKey}:${selected.item.key}`} config={config} group={selected.group} item={selected.item} rules={moduleRules} orgNames={orgNames} focusGrant={focusGrant} onClose={() => setSelectedKey(null)} onGrant={(item, form) => grant([item.key], form, `“${item.label}”`)} onRevoke={revoke} />}
        </div>
      )}

      {picked.length > 0 && tab === "Modules" && <div className="perm-bulk" role="region" aria-label="Selected accesses"><b>{picked.length} selected</b><span>in {moduleKey}</span><button type="button" className="perm-btn perm-btn-ghost perm-btn-sm" onClick={() => setPicked([])}>Clear</button><button type="button" className="perm-btn perm-btn-primary" onClick={() => setDialogOpen(true)}><Plus size={16} />Give to users…</button></div>}
      {dialogOpen && <GrantDialog config={config} keys={picked} orgNames={orgNames} onClose={() => setDialogOpen(false)} onGrant={(form) => { grant(picked, form, `${picked.length} ${picked.length === 1 ? "access" : "accesses"}`); setDialogOpen(false); setPicked([]); }} />}
      {toast && <div className="perm-toast" role="status" aria-live="polite"><span>{toast.message}</span>{toast.undo && <button type="button" onClick={toast.undo}><Undo2 size={15} />Undo</button>}</div>}
    </main>
  );
}