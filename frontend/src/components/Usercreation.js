import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  UserPlus, Search, Eye, Pencil, Trash2, X, Copy, Check, RefreshCw,
  EyeOff, ShieldAlert, ChevronLeft, ChevronRight, Plus,
} from "lucide-react";
import api from "../api";
import "./Usercreation.css";

const PAGE_SIZE = 8;

const errorText = (err) =>
  err.response?.data?.error || err.response?.data?.detail || "Could not reach the server. Please try again.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Names the built-in fields already use (extra fields can't reuse them)
const RESERVED_LABELS = [
  "name", "full name", "team", "teams handled", "email", "phone", "country code", "role", "status", "organization",
  "department", "designation", "date of joining", "joining date", "user id", "password",
];
const newCustomField = () => ({ id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, label: "", value: "" });

// Field names shown in the form / table / view. Users can rename them with the pencil icon.
const DEFAULT_LABELS = {
  code: "User ID", name: "Full Name", email: "Email", countryCode: "Country Code", phone: "Phone",
  designation: "Designation", joiningDate: "Date of Joining", role: "Role",
  status: "Status", organization: "Organization", department: "Department",
  password: "Temporary Password", team: "Team", managedTeams: "Teams Handled",
};
const LABELS_KEY = "uc_field_labels";
function loadLabels() {
  try { return { ...DEFAULT_LABELS, ...JSON.parse(localStorage.getItem(LABELS_KEY) || "{}") }; }
  catch (err) { return { ...DEFAULT_LABELS }; }
}

// Field name with a small pencil to rename it (click pencil -> type -> Enter / click away; Esc cancels)
function FieldLabel({ id, k, labels, onRename, required, rename }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const cancelled = useRef(false);
  const start = () => { cancelled.current = false; setDraft(labels[k]); setEditing(true); };
  const commit = () => { if (!cancelled.current) onRename(k, draft); setEditing(false); };

  if (editing) {
    return (
      <div className="uc-label-row">
        <input
          className="uc-label-input" autoFocus value={draft} maxLength={30}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelled.current = true; setEditing(false); }
          }}
        />
      </div>
    );
  }
  return (
    <div className="uc-label-row">
      <label htmlFor={id}>{labels[k]}{required && <> <b>*</b></>}</label>
      {rename && (
        <button type="button" className="uc-label-edit" title="Rename this field" onClick={start}><Pencil size={12} /></button>
      )}
    </div>
  );
}

const COUNTRY_CODES = [
  ["+91", "India"], ["+1", "USA / Canada"], ["+44", "UK"], ["+971", "UAE"], ["+65", "Singapore"],
  ["+61", "Australia"], ["+49", "Germany"], ["+33", "France"], ["+81", "Japan"],
  ["+27", "South Africa"], ["+64", "New Zealand"],
];

// [min, max] digits of the phone number, without country code and without the leading 0
const PHONE_LENGTHS = {
  "+91": [10, 10], "+1": [10, 10], "+44": [10, 10], "+971": [9, 9], "+65": [8, 8], "+61": [9, 9],
  "+49": [10, 11], "+33": [9, 9], "+81": [9, 10], "+27": [9, 9], "+64": [8, 10],
};
const phoneLimits = (code) => PHONE_LENGTHS[code] || [4, 15];
const lengthText = (code) => {
  const [min, max] = phoneLimits(code);
  return min === max ? `${max}` : `${min} to ${max}`;
};
// digits only, pasted country code / leading 0 removed, cut at the country's limit
const cleanPhone = (value, code) => {
  const text = value.trim();
  const local = text.startsWith(code) ? text.slice(code.length) : text;
  return local.replace(/\D/g, "").replace(/^0+/, "").slice(0, phoneLimits(code)[1]);
};

const EMPTY_FORM = {
  customFields: [], teamId: "", managedTeamIds: [],
  name: "", email: "", countryCode: "+91", phone: "", role: "User",
  organization: "", department: "", designation: "", joiningDate: "",
  password: "", status: "Active", sendEmail: true, code: "",
};

// 12-char temporary password (letters + digits + symbol, no look-alike characters)
function generatePassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#$%&*!"];
  const all = sets.join("");
  const pick = (chars) => chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length];
  const out = sets.map(pick);
  while (out.length < 12) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}

const initialsOf = (name) =>
  name.split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

// Manager / HR: avanga paakura teams. Mathavanga: avanga irukka team.
const teamsOf = (u) => (u.managedTeams?.length ? u.managedTeams : u.team ? [u.team] : []);

export default function UserCreation({ organizationFilter = "" } = {}) {
  const [access, setAccess] = useState([]);
  // server sonnadhu mattum. Edhaavadhu oru users access irundhaa view um undu (access.py maadhiri)
  const hasPermission = (key) =>
    key === "users.view" ? access.some((k) => k.startsWith("users.")) : access.includes(key);
  const [users, setUsers] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [roles, setRoles] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const canViewUsers = hasPermission("users.view");

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // {mode: add|edit|view|delete|created, user?, credentials?}
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [showPwd, setShowPwd] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState("");
  const [labels, setLabels] = useState(loadLabels);
  const [renameMode, setRenameMode] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/user-accounts/options/");
        setAccess(data.access);
        setOrganizations(data.organizations);
        setRoles(data.roles);
        setTeams(data.teams || []);
        if (data.access.some((k) => k.startsWith("users."))) setUsers((await api.get("/user-accounts/")).data);
      } catch (err) {
        if (err.response?.status !== 403) setLoadError(errorText(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const setLabel = (key, value) => {
    const v = value.trim() || DEFAULT_LABELS[key]; // empty -> back to the default name
    const clash = Object.entries(labels).some(([k, l]) => k !== key && l.toLowerCase() === v.toLowerCase());
    if (clash) return; // another field already uses this name
    setLabels((cur) => {
      const next = { ...cur, [key]: v };
      try { localStorage.setItem(LABELS_KEY, JSON.stringify(next)); } catch (err) { /* storage blocked */ }
      return next;
    });
  };

  const activeOrgs = useMemo(
    () => organizations.filter((o) => !organizationFilter || o.name === organizationFilter),
    [organizations, organizationFilter]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!organizationFilter || u.organization === organizationFilter) &&
        (!q || `${u.name} ${u.email} ${u.code} ${u.organization} ${u.department} ${teamsOf(u).join(" ")}`.toLowerCase().includes(q)) &&
        (roleFilter === "All" || u.role === roleFilter) &&
        (statusFilter === "All" || u.status === statusFilter)
    );
  }, [users, query, roleFilter, statusFilter, organizationFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const closeModal = () => { setModal(null); setForm(EMPTY_FORM); setErrors({}); setShowPwd(false); setCopied(false); setApiError(""); setSending(false); setRenameMode(false); };
  const openAdd = () => {
    if (!hasPermission("users.create")) return;
    setForm({ ...EMPTY_FORM, organization: organizationFilter || (organizations.length === 1 ? organizations[0].name : ""), password: generatePassword() });
    setErrors({}); setShowPwd(true); setModal({ mode: "add" });
  };
  const openEdit = (user) => {
    if (!hasPermission("users.update")) return;
    setForm({ ...EMPTY_FORM, ...user, password: "", customFields: (user.customFields || []).map((c) => ({ ...c })) });
    setErrors({}); setModal({ mode: "edit", user });
  };
  const setField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  // ----- extra (custom) fields -----
  const addCustomField = () =>
    setForm((f) => ({ ...f, customFields: [...f.customFields, newCustomField()] }));
  const updateCustomField = (id, key, value) => {
    setForm((f) => ({ ...f, customFields: f.customFields.map((c) => (c.id === id ? { ...c, [key]: value } : c)) }));
    setErrors((e) => ({ ...e, customFields: undefined }));
  };
  const removeCustomField = (id) => {
    setForm((f) => ({ ...f, customFields: f.customFields.filter((c) => c.id !== id) }));
    setErrors((e) => ({ ...e, customFields: undefined }));
  };

  const changeOrg = (name) => {
    const org = organizations.find((o) => o.name === name);
    setForm((f) => ({ ...f, organization: name, teamId: "", managedTeamIds: [], department: org ? org.department || "" : f.department }));
    setErrors((e) => ({ ...e, organization: undefined }));
  };

  const orgTeams = teams.filter((t) => t.organization === form.organization);
  const handlesTeams = ["Manager", "HR Manager"].includes(form.role);
  const toggleTeam = (id) => setField("managedTeamIds", form.managedTeamIds.includes(id)
    ? form.managedTeamIds.filter((teamId) => teamId !== id)
    : [...form.managedTeamIds, id]);

  const validate = () => {
    const e = {};
    const editingId = modal?.mode === "edit" ? modal.user.id : null;
    const sameName = (value) => value.trim().replace(/\s+/g, " ").toLowerCase();
    const nameChanged = !editingId || sameName(form.name) !== sameName(modal.user.name)
      || form.organization !== modal.user.organization;
    if (!form.name.trim()) e.name = `${labels.name} is required`;
    else if (nameChanged && users.some((u) => u.id !== editingId && u.organization === form.organization
      && sameName(u.name) === sameName(form.name)))
      e.name = `A user with this ${labels.name.toLowerCase()} already exists`;
    const [minDigits, maxDigits] = phoneLimits(form.countryCode);
    const digits = form.phone.length;
    if (digits && (!/^\d+$/.test(form.phone) || digits < minDigits || digits > maxDigits))
      e.phone = `Enter ${lengthText(form.countryCode)} digits for ${form.countryCode}`;
    if (!form.email.trim()) e.email = `${labels.email} is required`;
    else if (!EMAIL_RE.test(form.email.trim())) e.email = `Enter a valid ${labels.email.toLowerCase()}`;
    else if (users.some((u) => u.id !== editingId && u.email.toLowerCase() === form.email.trim().toLowerCase()))
      e.email = `A user with this ${labels.email.toLowerCase()} already exists`;
    if (!form.organization) e.organization = `Select ${labels.organization.toLowerCase()}`;
    if (handlesTeams && orgTeams.length && !form.managedTeamIds.length) e.managedTeamIds = "Select at least one team";
    if (modal?.mode === "edit") {
      if (!form.code.trim()) e.code = `${labels.code} is required`;
      else if (users.some((u) => u.id !== editingId && String(u.code).toLowerCase() === form.code.trim().toLowerCase()))
        e.code = `This ${labels.code} is already used`;
    }
    if (modal?.mode === "add" && form.password.length < 8) e.password = `${labels.password} must be at least 8 characters`;
    const seen = new Set();
    const reserved = [...RESERVED_LABELS, ...Object.values(labels).map((l) => l.toLowerCase())];
    for (const c of form.customFields) {
      const label = c.label.trim().toLowerCase();
      if (!label && !c.value.trim()) continue; // empty row, ignored
      if (!label) { e.customFields = "Give a name to every extra field"; break; }
      if (reserved.includes(label)) { e.customFields = `“${c.label.trim()}” already exists as a normal field`; break; }
      if (seen.has(label)) { e.customFields = `“${c.label.trim()}” is added twice`; break; }
      seen.add(label);
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async (ev) => {
    ev.preventDefault();
    if (modal?.mode === "add" ? !hasPermission("users.create") : !hasPermission("users.update")) return;
    if (sending || !validate()) return;
    const clean = {
      name: form.name.trim(), email: form.email.trim(),
      countryCode: form.countryCode, phone: form.phone,
      role: form.role, organization: form.organization,
      department: form.department.trim(), status: form.status,
      designation: form.designation.trim(), joiningDate: form.joiningDate,
      teamId: form.teamId, managedTeamIds: handlesTeams ? form.managedTeamIds : [],
      customFields: form.customFields
        .filter((c) => c.label.trim())
        .map((c) => ({ id: c.id, label: c.label.trim(), value: c.value.trim() })),
    };

    const payload = {
      ...clean,
      custom_fields: Object.fromEntries(clean.customFields.map((c) => [c.label, c.value])),
    };
    setSending(true);
    setApiError("");
    try {
      if (modal.mode === "edit") {
        const { data } = await api.put(`/user-accounts/${modal.user.id}/`, { ...payload, code: form.code.trim() });
        setUsers((list) => list.map((u) => (u.id === data.id ? data : u)));
        closeModal();
        return;
      }
      // server creates the account and emails the temporary password
      const { data } = await api.post("/user-accounts/", { ...payload, password: form.password, send_email: form.sendEmail });
      setUsers((list) => [data, ...list]);
      const credentials = { email: data.email, password: form.password };
      setForm(EMPTY_FORM); setErrors({}); setCopied(false); setSending(false);
      setModal({ mode: "created", user: data, credentials, emailSent: data.email_sent, emailRequested: form.sendEmail });
    } catch (err) {
      setErrors(err.response?.data?.errors || {});
      setApiError(errorText(err));
      setSending(false);
    }
  };

  const confirmDelete = async () => {
    if (!hasPermission("users.delete") || sending) return;
    setSending(true);
    setApiError("");
    try {
      await api.delete(`/user-accounts/${modal.user.id}/`);
      setUsers((list) => list.filter((u) => u.id !== modal.user.id));
      closeModal();
    } catch (err) {
      setApiError(errorText(err));
      setSending(false);
    }
  };

  const copyCredentials = async () => {
    const { email, password } = modal.credentials;
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nTemporary password: ${password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) { /* clipboard blocked */ }
  };

  const isForm = modal?.mode === "add" || modal?.mode === "edit";

  return (
    // Sidebar + Topbar come from <AdminLayout> (see the route in App.js), same as Timesheet / Payslip pages
    <>
      <main className="uc-page">
          {loading ? (
            <div className="uc-denied">Loading...</div>
          ) : loadError && !canViewUsers ? (
            <div className="uc-api-error">{loadError}</div>
          ) : !canViewUsers ? (
            <div className="uc-denied">
              <ShieldAlert size={34} />
              <h2>Access restricted</h2>
              <p>You don’t have permission to view users. Please contact your administrator.</p>
            </div>
          ) : (
            <>
              <header className="uc-header">
                <div className="uc-header-left">
                  <div className="uc-icon-box"><UserPlus /></div>
                  <div>
                    <h1 className="uc-title">User Creation</h1>
                    <p className="uc-subtitle">Create accounts and set the role, organization and department for each user.</p>
                  </div>
                </div>
                {hasPermission("users.create") && <button className="uc-add-btn" type="button" onClick={openAdd}>
                  <UserPlus size={16} /> Create User
                </button>}
              </header>

              <section className="uc-toolbar">
                <div className="uc-search">
                  <Search />
                  <input
                    type="search" value={query} placeholder="Search by name, email or ID..."
                    onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                  />
                </div>
                <div className="uc-filters">
                  <label>
                    <span>{labels.role}:</span>
                    <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
                      <option>All</option>
                      {roles.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>{labels.status}:</span>
                    <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                      <option>All</option><option>Active</option><option>Inactive</option>
                    </select>
                  </label>
                </div>
              </section>

              {loadError && <div className="uc-api-error">{loadError}</div>}

              <div className="uc-table-wrap">
                <table className="uc-table">
                  <thead>
                    <tr>
                      <th>{labels.name}</th><th>{labels.code}</th><th>{labels.role}</th><th>{labels.organization}</th>
                      <th>{labels.department}</th><th>{labels.team}</th><th>{labels.status}</th><th className="uc-actions-col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="uc-empty">
                          {loading ? "Loading..." : users.length === 0 ? "No users yet. Click “Create User” to add the first one." : "No users match your filters."}
                        </td>
                      </tr>
                    ) : (
                      pageRows.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <div className="uc-user-cell">
                              <span className="uc-avatar">{initialsOf(u.name)}</span>
                              <div><b>{u.name}</b><small>{u.email}</small></div>
                            </div>
                          </td>
                          <td className="uc-dim">{u.code}</td>
                          <td><span className="uc-role">{u.role}</span></td>
                          <td>{u.organization}</td>
                          <td className="uc-dim">{u.department || "—"}</td>
                          <td>
                            {teamsOf(u).length
                              ? <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{teamsOf(u).map((t) => <span className="uc-role" key={t}>{t}</span>)}</div>
                              : <span className="uc-dim">—</span>}
                          </td>
                          <td>
                            <span className={`uc-badge ${u.status === "Active" ? "uc-badge-active" : "uc-badge-inactive"}`}>{u.status}</span>
                          </td>
                          <td className="uc-actions-col">
                            <button className="uc-icon-btn" title="View" onClick={() => setModal({ mode: "view", user: u })}><Eye size={15} /></button>
                            {hasPermission("users.update") && <button className="uc-icon-btn" title="Edit" onClick={() => openEdit(u)}><Pencil size={15} /></button>}
                            {hasPermission("users.delete") && <button className="uc-icon-btn uc-danger" title="Delete" onClick={() => setModal({ mode: "delete", user: u })}><Trash2 size={15} /></button>}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <footer className="uc-footer">
                <span className="uc-showing">
                  Showing <strong>{pageRows.length}</strong> of <strong>{filtered.length}</strong> users
                </span>
                <div className="uc-pagination">
                  <button className="uc-page-btn" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} /> Prev</button>
                  <span className="uc-page-label">Page {currentPage} of {totalPages}</span>
                  <button className="uc-page-btn" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next <ChevronRight size={14} /></button>
                </div>
              </footer>
            </>
          )}
      </main>

      {/* ---------- Create / Edit ---------- */}
      {isForm && (
        <div className="uc-overlay" onMouseDown={closeModal}>
          <form className="uc-modal" onSubmit={handleSave} onMouseDown={(e) => e.stopPropagation()} noValidate>
            <div className="uc-modal-header">
              <h2>{modal.mode === "add" ? "Create User" : "Edit User"}</h2>
              <button type="button" className="uc-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="uc-modal-body">
              <div className="uc-rename-bar">
                <button type="button" className={`uc-rename-toggle${renameMode ? " on" : ""}`} onClick={() => setRenameMode((v) => !v)}>
                  {renameMode ? <><Check size={13} /> Done renaming</> : <><Pencil size={13} /> Rename fields</>}
                </button>
                {renameMode && <span>Click the pencil next to a name to change it.</span>}
              </div>
              {modal.mode === "edit" && (
                <div className="uc-field">
                  <FieldLabel id="uc-code" k="code" labels={labels} onRename={setLabel} rename={renameMode} required />
                  <input id="uc-code" value={form.code} onChange={(e) => setField("code", e.target.value)} placeholder="e.g. USR-0001" />
                  {errors.code && <em>{errors.code}</em>}
                </div>
              )}
              <div className="uc-field">
                <FieldLabel id="uc-name" k="name" labels={labels} onRename={setLabel} rename={renameMode} required />
                <input id="uc-name" value={form.name} onChange={(e) => setField("name", e.target.value)} placeholder="e.g. Saranya P" autoFocus />
                {errors.name && <em>{errors.name}</em>}
              </div>
              <div className="uc-field">
                <FieldLabel id="uc-email" k="email" labels={labels} onRename={setLabel} rename={renameMode} required />
                <input id="uc-email" type="email" value={form.email} onChange={(e) => setField("email", e.target.value)} placeholder="name@company.com" />
                {errors.email && <em>{errors.email}</em>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 3fr)", gap: 14 }}>
                <div className="uc-field">
                  <FieldLabel id="uc-country-code" k="countryCode" labels={labels} onRename={setLabel} rename={renameMode} />
                  <select id="uc-country-code" value={form.countryCode} onChange={(e) => {
                    const code = e.target.value;
                    setForm((f) => ({ ...f, countryCode: code, phone: f.phone.slice(0, phoneLimits(code)[1]) }));
                    setErrors((er) => ({ ...er, phone: undefined }));
                  }}>
                    {COUNTRY_CODES.map(([code, country]) => <option key={code} value={code}>{code} ({country})</option>)}
                    {!COUNTRY_CODES.some(([code]) => code === form.countryCode) && <option>{form.countryCode}</option>}
                  </select>
                </div>
                <div className="uc-field">
                  <FieldLabel id="uc-phone" k="phone" labels={labels} onRename={setLabel} rename={renameMode} />
                  <input id="uc-phone" type="tel" inputMode="numeric" value={form.phone}
                    onChange={(e) => setField("phone", cleanPhone(e.target.value, form.countryCode))}
                    placeholder={`${lengthText(form.countryCode)} digits`} />
                  {errors.phone && <em>{errors.phone}</em>}
                </div>
              </div>
              <div className="uc-row">
                <div className="uc-field">
                  <FieldLabel id="uc-designation" k="designation" labels={labels} onRename={setLabel} rename={renameMode} />
                  <input id="uc-designation" value={form.designation} onChange={(e) => setField("designation", e.target.value)} placeholder="e.g. React Developer" />
                </div>
                <div className="uc-field">
                  <FieldLabel id="uc-joining" k="joiningDate" labels={labels} onRename={setLabel} rename={renameMode} />
                  <input id="uc-joining" type="date" value={form.joiningDate} onChange={(e) => setField("joiningDate", e.target.value)} />
                </div>
              </div>
              <div className="uc-row">
                <div className="uc-field">
                  <FieldLabel id="uc-role" k="role" labels={labels} onRename={setLabel} rename={renameMode} required />
                  <select id="uc-role" value={form.role} onChange={(e) => setField("role", e.target.value)}>
                    {roles.map((r) => <option key={r}>{r}</option>)}
                    {form.role && !roles.includes(form.role) && <option>{form.role}</option>}
                  </select>
                </div>
                <div className="uc-field">
                  <FieldLabel id="uc-status" k="status" labels={labels} onRename={setLabel} rename={renameMode} />
                  <select id="uc-status" value={form.status} disabled={!hasPermission("users.status.change")} onChange={(e) => setField("status", e.target.value)}>
                    <option>Active</option><option>Inactive</option>
                  </select>
                </div>
              </div>
              <div className="uc-field">
                <FieldLabel id="uc-org" k="organization" labels={labels} onRename={setLabel} rename={renameMode} required />
                <select id="uc-org" value={form.organization} onChange={(e) => changeOrg(e.target.value)}>
                  <option value="">Select organization</option>
                  {activeOrgs.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
                  {form.organization && !activeOrgs.some((o) => o.name === form.organization) && (
                    <option value={form.organization}>{form.organization}</option>
                  )}
                </select>
                {errors.organization && <em>{errors.organization}</em>}
              </div>
              <div className="uc-field">
                <FieldLabel id="uc-dept" k="department" labels={labels} onRename={setLabel} rename={renameMode} />
                <input id="uc-dept" value={form.department} onChange={(e) => setField("department", e.target.value)} placeholder="Auto-filled from the organization" />
              </div>

              {(form.role === "User" || form.role === "Employee") && (
                <div className="uc-field">
                  <FieldLabel id="uc-team" k="team" labels={labels} onRename={setLabel} rename={renameMode} />
                  <select id="uc-team" value={form.teamId} onChange={(e) => setField("teamId", e.target.value)}>
                    <option value="">No team</option>
                    {orgTeams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  {errors.teamId && <em>{errors.teamId}</em>}
                </div>
              )}
              {handlesTeams && (
                <div className="uc-field">
                  <FieldLabel id="uc-teams" k="managedTeams" labels={labels} onRename={setLabel} rename={renameMode} required />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
                    {orgTeams.map((t) => (
                      <span key={t.id} onClick={() => toggleTeam(t.id)} style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                        <input type="checkbox" aria-label={t.name} checked={form.managedTeamIds.includes(t.id)} readOnly
                          style={{ width: 16, height: 16, padding: 0, margin: 0 }} />
                        {t.name}
                      </span>
                    ))}
                  </div>
                  {!orgTeams.length && <small>No teams in this organization yet.</small>}
                  {errors.managedTeamIds && <em>{errors.managedTeamIds}</em>}
                </div>
              )}

              {/* ---------- Extra fields ---------- */}
              <div className="uc-extra">
                <div className="uc-extra-head">
                  <b>Extra fields</b>
                  <small>Add any detail that isn’t in the form above.</small>
                </div>
                {form.customFields.map((c) => (
                  <div className="uc-extra-row" key={c.id}>
                    <input
                      value={c.label} placeholder="Field name (e.g. Blood Group)"
                      onChange={(e) => updateCustomField(c.id, "label", e.target.value)}
                    />
                    <input
                      value={c.value} placeholder="Value"
                      onChange={(e) => updateCustomField(c.id, "value", e.target.value)}
                    />
                    <button type="button" className="uc-icon-btn uc-danger" title="Remove field" onClick={() => removeCustomField(c.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {errors.customFields && <em className="uc-extra-error">{errors.customFields}</em>}
                <button type="button" className="uc-btn-secondary uc-extra-add" onClick={addCustomField}>
                  <Plus size={14} /> Add field
                </button>
              </div>

              {modal.mode === "add" && (
                <div className="uc-field">
                  <FieldLabel id="uc-password" k="password" labels={labels} onRename={setLabel} rename={renameMode} required />
                  <div className="uc-pwd">
                    <input
                      id="uc-password" type={showPwd ? "text" : "password"} value={form.password}
                      onChange={(e) => setField("password", e.target.value)}
                    />
                    <button type="button" title={showPwd ? "Hide" : "Show"} onClick={() => setShowPwd((v) => !v)}>
                      {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button type="button" title="Generate new password" onClick={() => setField("password", generatePassword())}>
                      <RefreshCw size={15} />
                    </button>
                  </div>
                  {errors.password && <em>{errors.password}</em>}
                  <small>The user should change this after the first login.</small>
                </div>
              )}
              {modal.mode === "add" && (
                <label className="uc-option">
                  <input type="checkbox" checked={form.sendEmail} onChange={(e) => setField("sendEmail", e.target.checked)} />
                  <span className="uc-switch" aria-hidden="true" />
                  <span className="uc-option-text">
                    <b>Email the login details to the user</b>
                    <small>
                      Sends the email and temporary password to{" "}
                      <i>{form.email.trim() || "the user's email address"}</i>
                    </small>
                  </span>
                </label>
              )}
              {apiError && <div className="uc-api-error">{apiError}</div>}
            </div>
            <div className="uc-modal-footer">
              <button type="button" className="uc-btn-secondary" onClick={closeModal}>Cancel</button>
              <button type="submit" className="uc-btn-primary" disabled={sending}>
                {sending ? "Saving..." : modal.mode === "add" ? "Create User" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------- Created: show credentials once ---------- */}
      {modal?.mode === "created" && (
        <div className="uc-overlay">
          <div className="uc-modal uc-modal-small">
            <div className="uc-modal-header">
              <h2>User created</h2>
              <button type="button" className="uc-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="uc-modal-body">
              <p className="uc-text"><b>{modal.user.name}</b> ({modal.user.code}) was added to <b>{modal.user.organization}</b>.</p>
              {modal.emailSent ? (
                <div className="uc-note uc-note-ok"><Check size={15} /> Login details were emailed to <b>{modal.credentials.email}</b>.</div>
              ) : (
                <div className="uc-note uc-note-warn">
                  {modal.emailRequested
                    ? "The user was created, but the email could not be sent. Please share these login details manually."
                    : "No email was sent. Share these login details with the user."}
                </div>
              )}
              <p className="uc-text">The password will not be shown again.</p>
              <div className="uc-cred">
                <div><span>Email</span><b>{modal.credentials.email}</b></div>
                <div><span>Temporary password</span><b className="uc-mono">{modal.credentials.password}</b></div>
              </div>
            </div>
            <div className="uc-modal-footer">
              <button type="button" className="uc-btn-secondary" onClick={copyCredentials}>
                {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
              </button>
              <button type="button" className="uc-btn-primary" onClick={closeModal}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- View ---------- */}
      {modal?.mode === "view" && (
        <div className="uc-overlay" onMouseDown={closeModal}>
          <div className="uc-modal uc-modal-small" onMouseDown={(e) => e.stopPropagation()}>
            <div className="uc-modal-header">
              <h2>User Details</h2>
              <button type="button" className="uc-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="uc-modal-body">
              {[
                [labels.name, modal.user.name], [labels.code, modal.user.code], [labels.email, modal.user.email],
                [labels.phone, modal.user.phone ? `${modal.user.countryCode} ${modal.user.phone}` : "—"], [labels.role, modal.user.role],
                [labels.designation, modal.user.designation || "—"], [labels.joiningDate, modal.user.joiningDate || "—"],
                [labels.organization, modal.user.organization], [labels.department, modal.user.department || "—"],
                [labels.status, modal.user.status],
                [labels.team, modal.user.team || "—"],
                [labels.managedTeams, (modal.user.managedTeams || []).join(", ") || "—"], ["Created on", modal.user.createdAt],
                ...(modal.user.customFields || []).map((c) => [c.label, c.value || "—"]),
              ].map(([l, v]) => (
                <div className="uc-view-row" key={l}><span>{l}</span><b>{v}</b></div>
              ))}
            </div>
            <div className="uc-modal-footer">
              <button type="button" className="uc-btn-primary" onClick={closeModal}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Delete ---------- */}
      {modal?.mode === "delete" && (
        <div className="uc-overlay" onMouseDown={closeModal}>
          <div className="uc-modal uc-modal-small" onMouseDown={(e) => e.stopPropagation()}>
            <div className="uc-modal-header">
              <h2>Delete User</h2>
              <button type="button" className="uc-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="uc-modal-body">
              <p className="uc-text">Are you sure you want to delete <b>{modal.user.name}</b>? This action cannot be undone.</p>
              {apiError && <div className="uc-api-error">{apiError}</div>}
            </div>
            <div className="uc-modal-footer">
              <button type="button" className="uc-btn-secondary" onClick={closeModal}>Cancel</button>
              <button type="button" className="uc-btn-danger" onClick={confirmDelete} disabled={sending}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}