import { useEffect, useMemo, useRef, useState } from "react";
import "./Offboarding.css";
import api from "../api";
import { OrgPicker } from "./Leavepermission";
import { useHasPermission } from "./permissionSystem";

/* ---------- Constants (keys must match offboarding.py) ---------- */
const DEPARTMENTS = ["Engineering", "Human Resources", "Finance", "Sales", "Marketing", "Operations", "Design"];
const EXIT_TYPES = ["Resignation", "Termination", "Retirement", "Contract end", "Mutual separation"];
const FNF = ["Pending", "Processing", "Paid"];
const CHECKLIST = [
  { key: "itAssets", label: "Laptop and assets returned", owner: "IT" },
  { key: "access", label: "Email and system access revoked", owner: "IT" },
  { key: "knowledge", label: "Knowledge transfer completed", owner: "Manager" },
  { key: "finance", label: "Dues and loans cleared", owner: "Finance" },
  { key: "documents", label: "ID card and documents collected", owner: "HR" },
  { key: "exitInterview", label: "Exit interview done", owner: "HR" },
];

const blank = { empId: "", name: "", email: "", phone: "", designation: "", department: "Engineering", manager: "", joinedOn: "", resignedOn: "", lastWorkingDay: "", exitType: "Resignation", reason: "", fnfAmount: 0, fnfStatus: "Pending" };

/* ---------- Helpers ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.ceil((new Date(b) - new Date(a)) / 86400000);
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const rupees = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const initials = (n) => n.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const doneCount = (e) => CHECKLIST.filter((c) => e.checklist[c.key]).length;
const statusOf = (e) => (e.relievedOn ? "Relieved" : doneCount(e) > 0 ? "Clearance" : "Notice Period");
const pendingOwners = (e) => [...new Set(CHECKLIST.filter((c) => !e.checklist[c.key]).map((c) => c.owner))];
const stageKey = (e) => statusOf(e).split(" ")[0].toLowerCase();
const fnfTone = (s) => (s === "Paid" ? "green" : s === "Processing" ? "amber" : "red");

function tenure(from, to) {
  if (!from || !to) return "—";
  const m = Math.max(0, Math.round(daysBetween(from, to) / 30.4));
  const y = Math.floor(m / 12);
  return `${y ? `${y} yr${y > 1 ? "s" : ""} ` : ""}${m % 12} mo`;
}
function dueInfo(e) {
  if (e.relievedOn) return { text: "Relieved", tone: "green" };
  const d = daysBetween(today(), e.lastWorkingDay);
  if (d < 0) return { text: `${-d} ${-d === 1 ? "day" : "days"} overdue`, tone: "red" };
  if (d === 0) return { text: "Last day today", tone: "red" };
  return { text: `${d} ${d === 1 ? "day" : "days"} left`, tone: d <= 3 ? "red" : d <= 7 ? "amber" : "neutral" };
}
function useEscape(fn) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && fn();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [fn]);
}

/* ---------- Modal (forms and confirmations) ---------- */
function Modal({ title, subtitle, onClose, size = "md", children }) {
  useEscape(onClose);
  return (
    <div className="ob-overlay" onClick={onClose}>
      <div className={`ob-modal ob-modal--${size}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="ob-modal__head">
          <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
          <button className="ob-icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Add / Edit form ---------- */
// Phone: "+91 9876543210" format. Country code-ku etha digit count [min, max]
const PHONE_LENGTHS = { "+91": [10, 10], "+1": [10, 10], "+44": [10, 10], "+971": [9, 9], "+65": [8, 8], "+61": [9, 9],
  "+49": [10, 11], "+33": [9, 9], "+81": [9, 10], "+27": [9, 9], "+64": [8, 10] };
const splitPhone = (value) => {
  const text = String(value || "").replace(/ /g, "");
  const found = Object.keys(PHONE_LENGTHS).sort((a, b) => b.length - a.length).find((c) => text.startsWith(c));
  return { code: found || "+91", number: (found ? text.slice(found.length) : text).replace(/\D/g, "") };
};
const validPhone = (value) => {
  const text = String(value || "").replace(/ /g, "");
  const { code, number } = splitPhone(text);
  const [min, max] = PHONE_LENGTHS[code];
  const known = !text.startsWith("+") || text.startsWith(code);
  return known && number.length >= min && number.length <= max;
};
const phoneError = (value) => {
  const { code } = splitPhone(value);
  const [min, max] = PHONE_LENGTHS[code];
  return `Enter a ${min === max ? min : `${min}-${max}`} digit number for ${code}`;
};

function PhoneInput({ value, onChange, readOnly, required }) {
  const parts = splitPhone(value);
  const [chosen, setChosen] = useState(parts.code); // number empty-a irukkum bodhu code-a nyabagam vechukka
  const code = value ? parts.code : chosen;
  const emit = (c, n) => { setChosen(c); onChange(n ? `${c} ${n}` : ""); };
  const type = (e) => {
    const text = e.target.value;
    const next = text.trim().startsWith("+") ? splitPhone(text) : { code, number: text.replace(/\D/g, "") };
    emit(next.code, next.number.slice(0, PHONE_LENGTHS[next.code][1]));
  };
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <select aria-label="Country code" value={code} disabled={readOnly} onChange={(e) => emit(e.target.value, parts.number)}
        style={{ flex: "0 0 96px", width: 96 }}>
        {Object.keys(PHONE_LENGTHS).map((c) => <option key={c}>{c}</option>)}
      </select>
      <input type="tel" inputMode="numeric" aria-label="Phone number" value={parts.number} onChange={type}
        readOnly={readOnly} required={required} style={{ flex: 1, minWidth: 0 }}
        ref={(el) => el?.setCustomValidity(readOnly || !value || validPhone(value) ? "" : phoneError(value))} />
    </div>
  );
}

const dateLabel = (type) => (type === "Resignation" ? "Resignation date" : type === "Termination" ? "Termination date" : "");
// Last working day: joining date-kum resignation / termination date-kum munnadi irukka koodadhu
const minLastDay = (e) => [e.joinedOn, dateLabel(e.exitType) ? e.resignedOn : ""].filter(Boolean).sort().pop();

function EmployeeForm({ initial, orgId, taken, onSave, onClose }) {
  const isNew = !initial.id;
  const [f, setF] = useState(initial);
  const [people, setPeople] = useState(null); // null = loading
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!isNew) return;
    const firstOrg = () => api.get("organizations/", { params: { status: "Active", page_size: 100 } }).then((r) => r.data.results[0]?.id);
    Promise.resolve(orgId || firstOrg())
      .then((id) => api.get(`organizations/${id}/employees/`))
      .then((r) => setPeople(r.data.results))
      .catch((err) => { setPeople([]); setError(err.response?.data?.detail || "Could not load employees."); });
  }, [isNew, orgId]);

  const options = (people || []).filter((p) => !taken.includes(p.user_code));
  const optionText = (p) => `${p.name} (${p.user_code})`;
  const pick = (e) => {
    const value = e.target.value;
    const p = options.find((x) => optionText(x) === value) || null;
    e.target.setCustomValidity(p ? "" : "Select an employee from the list");
    setSearch(value);
    setPicked(p);
    // employee details come only from the selected record
    setF({
      ...f,
      name: p?.name || "", empId: p?.user_code || "", email: p?.email || "", phone: p?.phone || "",
      designation: p?.designation || "", department: DEPARTMENTS.includes(p?.department) ? p.department : "",
      manager: p?.manager || "", joinedOn: p?.joined_on || "",
    });
  };

  // read-only when the value came from the record; open only if the record does not have it
  const isLocked = (k, source) => !isNew || !picked || Boolean(source && f[k] && (k !== "phone" || validPhone(source)));
  const auto = (k, label, source, props = {}) => {
    const locked = isLocked(k, source);
    return (
      <label className="ob-field">{label}
        <input required value={f[k] || ""} onChange={set(k)} {...props} readOnly={locked} />
      </label>
    );
  };

  const submit = (e) => {
    e.preventDefault();
    if (isNew && !picked) return;
    onSave({ ...f, reason: f.reason.trim(), resignedOn: dateLabel(f.exitType) ? f.resignedOn : "", fnfAmount: Number(f.fnfAmount) });
  };

  return (
    <Modal title={isNew ? "Initiate offboarding" : "Edit exit details"} subtitle="Employee details and exit schedule" onClose={onClose} size="lg">
      <form className="ob-form" onSubmit={submit}>
        <p className="ob-form__group">Employee</p>
        {isNew && (
          <label className="ob-field ob-full">Employee
            <input required type="search" list="ob-people" value={search} onChange={pick} autoComplete="off"
              placeholder={people === null ? "Loading employees…" : "Type a name or employee ID"} />
            <datalist id="ob-people">{options.map((p) => <option key={p.id} value={optionText(p)} />)}</datalist>
            {error && <small role="alert">{error}</small>}
          </label>
        )}
        {auto("name", "Full name", picked?.name)}
        {auto("empId", "Employee ID", picked?.user_code)}
        {auto("email", "Email", picked?.email, { type: "email" })}
        <div className="ob-field">Phone
          <PhoneInput required value={f.phone} readOnly={isLocked("phone", picked?.phone)} onChange={(phone) => setF({ ...f, phone })} />
          {picked && f.phone && !validPhone(f.phone) && <small role="alert" style={{ color: "#dc2626" }}>{phoneError(f.phone)}</small>}
        </div>
        {auto("designation", "Designation", picked?.designation)}
        {isNew && picked && !DEPARTMENTS.includes(picked.department) ? (
          <label className="ob-field">Department
            <select required value={f.department} onChange={set("department")}>
              <option value="">Select department</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
        ) : (
          <label className="ob-field">Department<input readOnly value={picked || !isNew ? f.department : ""} /></label>
        )}
        {auto("manager", "Reporting manager", picked?.manager)}
        {auto("joinedOn", "Joining date", picked?.joined_on, { type: "date" })}

        <p className="ob-form__group">Exit details</p>
        <label className="ob-field">Exit type
          <select value={f.exitType} onChange={set("exitType")}>{EXIT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        </label>
        {dateLabel(f.exitType) && (
          <label className="ob-field">{dateLabel(f.exitType)}
            <input required type="date" value={f.resignedOn || ""} onChange={set("resignedOn")} />
          </label>
        )}
        <label className="ob-field">Last working day
          <input required type="date" min={minLastDay(f)} value={f.lastWorkingDay || ""} onChange={set("lastWorkingDay")} />
        </label>
        <label className="ob-field ob-full">Reason for leaving
          <textarea required rows="3" maxLength={255} value={f.reason} onChange={(e) => { e.target.setCustomValidity(e.target.value.trim() ? "" : "Enter the reason"); set("reason")(e); }} />
        </label>

        <div className="ob-actions ob-full">
          <button type="button" className="ob-btn ob-btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="ob-btn ob-btn--primary">{isNew ? "Start offboarding" : "Save changes"}</button>
        </div>
      </form>
    </Modal>
  );
}

const EMPLOYEE_KEYS = ["name", "empId", "designation", "manager", "joinedOn", "phone", "email"];

/* ---------- Inline details panel (opens under the row) ---------- */
function Details({ emp, patch, onRelieve, onClose }) {
  const done = doneCount(emp);
  const locked = statusOf(emp) === "Relieved";
  // thappaana pazhaya phone na edit panna open ah irukkum
  const phoneLock = useRef({});
  if (phoneLock.current.id !== emp.id) phoneLock.current = { id: emp.id, locked: validPhone(emp.phone) };
  const toggle = (key) => patch({ checklist: { ...emp.checklist, [key]: !emp.checklist[key] } });

  const steps = [
    { label: "Exit started", note: emp.exitType, on: true },
    { label: "Clearance", note: `${done} of ${CHECKLIST.length} done`, on: done > 0 || locked },
    { label: "Last day", note: fmt(emp.lastWorkingDay), on: locked },
    { label: "Relieved", note: locked ? fmt(emp.relievedOn) : "Pending", on: locked },
  ];
  const F = (k, label, props = {}) => (
    <label key={k} className="ob-field">{label}
      <input value={emp[k] ?? ""} readOnly={EMPLOYEE_KEYS.includes(k) && Boolean(emp[k])} onChange={(e) => patch({ [k]: e.target.value })} {...props} />
    </label>
  );
  const S = (k, label, options) => (
    <label key={k} className="ob-field">{label}
      <select value={emp[k]} onChange={(e) => patch({ [k]: e.target.value })}>{options.map((o) => <option key={o}>{o}</option>)}</select>
    </label>
  );

  return (
    <div className="ob-panel">
      <ol className="ob-steps">
        {steps.map((s) => (
          <li key={s.label} className={s.on ? "is-done" : ""}><b>{s.label}</b><span>{s.note}</span></li>
        ))}
      </ol>

      <div className="ob-panel__grid">
        <div className="ob-panel__col">
          <section className="ob-block">
            <div className="ob-block__head"><h3>Clearance checklist</h3><span>{done} of {CHECKLIST.length}</span></div>
            <div className="ob-meter" aria-hidden="true"><i style={{ width: `${(done / CHECKLIST.length) * 100}%` }} /></div>
            {CHECKLIST.map((c) => (
              <label key={c.key} className={`ob-task ${emp.checklist[c.key] ? "is-done" : ""}`}>
                <input type="checkbox" checked={emp.checklist[c.key]} onChange={() => toggle(c.key)} />
                <span>{c.label}</span><em>{c.owner}</em>
              </label>
            ))}
          </section>

          <section className="ob-block">
            <div className="ob-block__head"><h3>Letters</h3></div>
            {[["relieving", "Relieving letter issued"], ["experience", "Experience letter issued"]].map(([k, label]) => (
              <label key={k} className={`ob-task ${emp.letters[k] ? "is-done" : ""}`}>
                <input type="checkbox" checked={emp.letters[k]} onChange={() => patch({ letters: { ...emp.letters, [k]: !emp.letters[k] } })} />
                <span>{label}</span>
              </label>
            ))}
          </section>

          <section className="ob-block">
            <div className="ob-block__head"><h3>Exit interview</h3></div>
            <div className="ob-pair">
              <div className="ob-field">
                Rating
                <div className="ob-stars" role="radiogroup" aria-label="Exit interview rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={Number(emp.rating) === n} aria-label={`${n} of 5`}
                      className={n <= Number(emp.rating) ? "is-on" : ""} style={{ color: n <= Number(emp.rating) ? "#f59e0b" : "#cbd5e1" }}
                      onClick={() => patch({ rating: Number(emp.rating) === n ? 0 : n })}>★</button>
                  ))}
                </div>
              </div>
              <label className="ob-field">Eligible for rehire
                <select value={emp.rehire} onChange={(e) => patch({ rehire: e.target.value })}>
                  <option>Yes</option><option>Maybe</option><option>No</option>
                </select>
              </label>
            </div>
            <label className="ob-field">Feedback notes
              <textarea rows="3" value={emp.feedback} onChange={(e) => patch({ feedback: e.target.value })} placeholder="Why is the employee leaving? Suggestions for the company?" />
            </label>
          </section>
        </div>

        <div className="ob-panel__col">
          <section className="ob-block">
            <div className="ob-block__head"><h3>Employee</h3><span>Tenure {tenure(emp.joinedOn, emp.relievedOn || emp.lastWorkingDay)}</span></div>
            <div className="ob-editgrid">
              {F("name", "Full name")}
              {F("empId", "Employee ID")}
              {F("designation", "Designation")}
              <label className="ob-field">Department<input readOnly value={emp.department} /></label>
              {F("manager", "Reporting manager")}
              {F("joinedOn", "Joined on", { type: "date" })}
              <div className="ob-field">Phone
                <PhoneInput key={emp.id} value={emp.phone} readOnly={phoneLock.current.locked} onChange={(phone) => patch({ phone })} />
                {emp.phone && !validPhone(emp.phone) && <small role="alert" style={{ color: "#dc2626" }}>{phoneError(emp.phone)}</small>}
              </div>
              {F("email", "Email", { type: "email" })}
            </div>
          </section>

          <section className="ob-block">
            <div className="ob-block__head"><h3>Exit details</h3></div>
            <div className="ob-editgrid">
              {S("exitType", "Exit type", EXIT_TYPES)}
              {F("reason", "Reason for leaving")}
            </div>
            <div className="ob-editgrid ob-editgrid--dates">
              {dateLabel(emp.exitType) && F("resignedOn", dateLabel(emp.exitType), { type: "date" })}
              {F("lastWorkingDay", "Last working day", { type: "date", required: true, min: minLastDay(emp) })}
              {locked && F("relievedOn", "Relieved on", { type: "date" })}
            </div>
          </section>

          <section className="ob-block">
            <div className="ob-block__head"><h3>Full and final settlement</h3><strong className="ob-amount">{rupees(emp.fnfAmount || 0)}</strong></div>
            <div className="ob-pair">
              <label className="ob-field">Amount (₹)
                <input type="number" min="0" value={emp.fnfAmount} onChange={(e) => patch({ fnfAmount: e.target.value })} />
              </label>
              <label className="ob-field">Status
                <select value={emp.fnfStatus} onChange={(e) => patch({ fnfStatus: e.target.value })}>
                  {FNF.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            </div>
          </section>
        </div>
      </div>

      <div className="ob-panel__foot">
        <button className="ob-btn ob-btn--ghost" onClick={onClose}>Collapse</button>
        {locked
          ? <button className="ob-btn ob-btn--ghost" onClick={() => patch({ relievedOn: "" })}>Reopen offboarding</button>
          : <button className="ob-btn ob-btn--primary" onClick={onRelieve}>Mark as relieved</button>}
      </div>
    </div>
  );
}

/* ---------- Main page ---------- */
export default function Offboarding({ organizationId }) {
  const [org, setOrg] = useState(organizationId || "");
  const [orgs, setOrgs] = useState([]);
  const orgParams = { params: { org: org || undefined } };
  useEffect(() => {
    // Super Admin-ku mattum onnuku mela organization varum
    if (!organizationId) api.get("organizations/", { params: { status: "Active", page_size: 100 } }).then((r) => setOrgs(r.data.results.length > 1 ? r.data.results : [])).catch(() => {});
  }, [organizationId]);
  const [emps, setEmps] = useState([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("Notice Period"); // no "Everyone" tab, starts on first stage
  const [dept, setDept] = useState("All");
  const [type, setType] = useState("All");
  const [sort, setSort] = useState("lwd");
  const [modal, setModal] = useState(null); // { type, id?, emp? }
  const [openId, setOpenId] = useState(null); // row expanded inline
  const [toast, setToast] = useState("");
  const canCreate = useHasPermission("offboarding.create");
  const canUpdate = useHasPermission("offboarding.update");
  const canDelete = useHasPermission("offboarding.delete");
  const canRelieve = useHasPermission("offboarding.relieve");
  const canReopen = useHasPermission("offboarding.reopen");
  const canSettle = useHasPermission("offboarding.settlement.update");
  const allowed = (k, v) => (k === "relievedOn" ? (v ? canRelieve : canReopen) : k === "fnfAmount" || k === "fnfStatus" ? canSettle : canUpdate);
  const denied = () => notify("You do not have access to do this.");

  const notify = (m) => { setToast(m); setTimeout(() => setToast(""), 2500); };
  const pending = useRef({}); // id -> { data, timer }
  const fail = (err) => notify(err.response?.data?.detail || "Request failed. Please try again.");
  const load = () => api.get("offboarding/", orgParams).then((r) => setEmps(r.data)).catch(fail);
  useEffect(() => { load(); }, [org]);
  const local = (id, p) => setEmps((all) => all.map((e) => (e.id === id ? { ...e, ...p } : e)));
  const flush = (id, extra = {}) => {
    clearTimeout(pending.current[id]?.timer);
    const data = { ...pending.current[id]?.data, ...extra };
    delete pending.current[id];
    return api.patch(`offboarding/${id}/`, data, orgParams).then(() => true).catch((err) => { fail(err); load(); return false; });
  };
  // update the screen at once, save after the user stops typing
  const patch = (id, p) => {
    if (!Object.entries(p).every(([k, v]) => allowed(k, v))) return denied();
    if ("lastWorkingDay" in p || "resignedOn" in p || "exitType" in p) {
      const next = { ...emps.find((e) => e.id === id), ...p };
      const exitDate = dateLabel(next.exitType) ? next.resignedOn : "";
      if (exitDate >= "1900" && next.lastWorkingDay >= "1900" && next.lastWorkingDay < exitDate)
        return notify(`Last working day cannot be before the ${dateLabel(next.exitType).toLowerCase()}`);
    }
    if ("lastWorkingDay" in p) {
      const joined = emps.find((e) => e.id === id)?.joinedOn;
      if (!p.lastWorkingDay) return notify("Last working day is required");
      if (p.lastWorkingDay >= "1900" && joined && p.lastWorkingDay < joined) return notify("Last working day cannot be before the joining date");
    }
    local(id, p);
    if (p.phone && !validPhone(p.phone)) { // muzhu number varum varai save panna koodadhu
      delete pending.current[id]?.data.phone;
      return undefined;
    }
    const item = pending.current[id] || { data: {} };
    clearTimeout(item.timer);
    Object.assign(item.data, p);
    item.timer = setTimeout(() => flush(id), 800);
    pending.current[id] = item;
  };
  const active = modal?.id ? emps.find((e) => e.id === modal.id) : null;

  const count = (s) => emps.filter((e) => statusOf(e) === s).length;
  const stats = {
    notice: count("Notice Period"),
    clearance: count("Clearance"),
    soon: emps.filter((e) => !e.relievedOn && daysBetween(today(), e.lastWorkingDay) <= 7).length,
    relieved: count("Relieved"),
    fnf: emps.filter((e) => e.fnfStatus !== "Paid").length,
    fnfDue: emps.filter((e) => e.fnfStatus !== "Paid").reduce((s, e) => s + Number(e.fnfAmount || 0), 0),
    live: emps.filter((e) => !e.relievedOn).length,
    depts: new Set(emps.filter((e) => !e.relievedOn).map((e) => e.department)).size,
  };

  const visible = useMemo(() => {
    const sorters = {
      lwd: (a, b) => a.lastWorkingDay.localeCompare(b.lastWorkingDay),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return emps
      .filter((e) => statusOf(e) === status)
      .filter((e) => dept === "All" || e.department === dept)
      .filter((e) => type === "All" || e.exitType === type)
      .filter((e) => `${e.name} ${e.empId} ${e.designation}`.toLowerCase().includes(q.toLowerCase()))
      .sort(sorters[sort]);
  }, [emps, q, status, dept, type, sort]);

  const save = async (data) => {
    try {
      if (data.id) await api.patch(`offboarding/${data.id}/`, data, orgParams);
      else await api.post("offboarding/", data, orgParams);
      await load(); setModal(null);
    } catch (err) { fail(err); }
  };
  const relieve = async (e) => {
    if (!canRelieve) return denied();
    if (doneCount(e) < CHECKLIST.length) return notify("Complete all clearance items first");
    if (e.fnfStatus !== "Paid") return notify("Mark full and final settlement as Paid first");
    if (await flush(e.id, { relievedOn: today() })) { await load(); }
  };
  const remove = async (id) => {
    try {
      clearTimeout(pending.current[id]?.timer); delete pending.current[id];
      await api.delete(`offboarding/${id}/`, orgParams);
      await load(); setModal(null); if (openId === id) setOpenId(null);
    } catch (err) { fail(err); }
  };
  const filtersOn = q || dept !== "All" || type !== "All";
  const clearFilters = () => { setQ(""); setDept("All"); setType("All"); };

  const summary = (() => {
    if (!stats.soon && !stats.fnf) return "Nobody leaves in the next 7 days and every settlement is paid.";
    const bits = [];
    if (stats.soon) bits.push(`${stats.soon} ${stats.soon === 1 ? "person leaves" : "people leave"} within 7 days`);
    if (stats.fnf) bits.push(`${stats.fnf} full and final ${stats.fnf === 1 ? "settlement is" : "settlements are"} unpaid`);
    return `${bits.join(" and ")}.`;
  })();

  const tabs = [
    { key: "Notice Period", label: "Serving notice", n: stats.notice },
    { key: "Clearance", label: "In clearance", n: stats.clearance },
    { key: "Relieved", label: "Relieved", n: stats.relieved },
  ];

  return (
    <div className="ob">
      {!organizationId && <OrgPicker orgs={orgs} value={org || orgs[0]?.id || ""} onChange={(id) => { setModal(null); setOpenId(null); setEmps([]); setOrg(id); }} />}
      <header className="ob-top">
        <div className="ob-top__main">
          <h1>Offboarding</h1>
          <p>{summary}</p>
        </div>
        {canCreate && (
          <button className="ob-btn ob-btn--primary ob-btn--lg ob-top__cta" onClick={() => setModal({ type: "form", emp: blank })}>
            <span className="ob-plus" aria-hidden="true">+</span> Start offboarding
          </button>
        )}
        <div className="ob-kpis">
          <div className="ob-kpi"><span>Leaving within 7 days</span><strong>{stats.soon}</strong></div>
          <div className="ob-kpi"><span>Still on the rolls</span><strong>{stats.live}</strong></div>
          <div className="ob-kpi"><span>Departments affected</span><strong>{stats.depts}</strong></div>
        </div>
        <div className="ob-flow" aria-label="Offboarding pipeline">
          <div className="ob-flow__bar">
            {tabs.map((t, i) => (
              <button key={t.key} className={`ob-flow__seg ob-flow__seg--${i}`} style={{ flexGrow: Math.max(t.n, 0.35) }}
                onClick={() => setStatus(t.key)} aria-label={`${t.label}: ${t.n}`} />
            ))}
          </div>
          <div className="ob-flow__legend">
            {tabs.map((t, i) => (
              <button key={t.key} onClick={() => setStatus(t.key)}><i className={`ob-flow__seg--${i}`} />{t.label} <b>{t.n}</b></button>
            ))}
          </div>
        </div>
      </header>

      <div className="ob-tabs" role="tablist" aria-label="Offboarding stage">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={status === t.key} className="ob-tab" onClick={() => setStatus(t.key)}>
            <b>{t.n}</b> {t.label}
          </button>
        ))}
      </div>

      <section className="ob-toolbar">
        <input className="ob-search" type="search" placeholder="Search by name, employee ID or designation" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="ob-select" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
          <option value="All">All departments</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className="ob-select" value={type} onChange={(e) => setType(e.target.value)} aria-label="Exit type">
          <option value="All">All exit types</option>{EXIT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select className="ob-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="lwd">Leaving soonest</option><option value="name">Name A–Z</option>
        </select>
        {filtersOn && <button className="ob-btn ob-btn--quiet" onClick={clearFilters}>Clear filters</button>}
      </section>

      <main className="ob-table">
        {visible.length > 0 && (
          <div className="ob-tr ob-tr--head" aria-hidden="true">
            <span>Employee</span><span>Progress</span><span>Last working day</span><span>Full and final</span><span />
          </div>
        )}

        {visible.length === 0 && (
          <div className="ob-emptybox">
            <h3>{filtersOn ? "No one matches these filters" : `No one is ${tabs.find((t) => t.key === status).label.toLowerCase()} right now`}</h3>
            <p>{filtersOn ? "Clear the filters to see everyone in this stage." : "Try another stage above, or start a new offboarding."}</p>
            {filtersOn && <button className="ob-btn ob-btn--ghost" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}

        {visible.map((e) => {
          const st = statusOf(e);
          const key = stageKey(e);
          const done = doneCount(e);
          const due = dueInfo(e);
          const open = openId === e.id;
          const toggleRow = () => setOpenId(open ? null : e.id);
          return (
            <div key={e.id} className={`ob-item ${open ? "is-open" : ""}`}>
              <article className={`ob-tr ob-tr--${key}`} onClick={toggleRow}>
                <div className="ob-td ob-person">
                  <span className="ob-avatar">{initials(e.name)}</span>
                  <div>
                    <button className="ob-name" aria-expanded={open} onClick={(ev) => { ev.stopPropagation(); toggleRow(); }}>{e.name}</button>
                    <p>{e.designation}, {e.department}</p>
                    <small>{e.empId}, {e.exitType}</small>
                    <small className="ob-mgr">Reports to {e.manager}</small>
                  </div>
                </div>

                <div className="ob-td" data-label="Progress">
                  <span className={`ob-stage ob-stage--${key}`}>{st}</span>
                  <div className="ob-pips" aria-hidden="true">
                    {CHECKLIST.map((c, i) => <i key={c.key} className={i < done ? "is-on" : ""} />)}
                  </div>
                  <small>{done} of {CHECKLIST.length} cleared</small>
                  {!e.relievedOn && (
                    <span className="ob-wait">Waiting on {pendingOwners(e).map((o) => <b key={o}>{o}</b>)}</span>
                  )}
                </div>

                <div className="ob-td" data-label="Last working day">
                  <strong>{fmt(e.lastWorkingDay)}</strong>
                  <span className={`ob-chip-due ob-chip-due--${due.tone}`}>{due.text}</span>
                </div>

                <div className="ob-td" data-label="Full and final">
                  <strong>{rupees(e.fnfAmount)}</strong>
                  <span className={`ob-chip-due ob-chip-due--${fnfTone(e.fnfStatus)}`}>{e.fnfStatus}</span>
                </div>

                <div className="ob-td ob-rowactions">
                  {canUpdate && <button className="ob-btn ob-btn--quiet" onClick={(ev) => { ev.stopPropagation(); setModal({ type: "form", emp: e }); }}>Edit</button>}
                  {canDelete && <button className="ob-btn ob-btn--quiet ob-btn--danger-text" onClick={(ev) => { ev.stopPropagation(); setModal({ type: "delete", id: e.id }); }}>Delete</button>}
                  <button className="ob-btn ob-btn--quiet ob-chevron" aria-label={open ? "Collapse details" : "Expand details"} aria-expanded={open} onClick={(ev) => { ev.stopPropagation(); toggleRow(); }}>▾</button>
                </div>
              </article>

              {open && <Details emp={e} patch={(p) => patch(e.id, p)} onRelieve={() => relieve(e)} onClose={() => setOpenId(null)} />}
            </div>
          );
        })}
      </main>

      {modal?.type === "form" && <EmployeeForm initial={modal.emp} orgId={org} taken={emps.map((e) => e.empId)} onSave={save} onClose={() => setModal(null)} />}
      {modal?.type === "delete" && active && (
        <Modal title="Delete this record?" onClose={() => setModal(null)}>
          <p className="ob-confirm">The offboarding record of {active.name} ({active.empId}) will be removed permanently.</p>
          <div className="ob-actions">
            <button className="ob-btn ob-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
            <button className="ob-btn ob-btn--danger-solid" onClick={() => remove(active.id)}>Delete record</button>
          </div>
        </Modal>
      )}

      {toast && <div className="ob-toast" role="status">{toast}</div>}
    </div>
  );
}