import React, { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search, Users, Clock3, CheckCircle2, XCircle, ClipboardList, X, Pencil, Trash2, UserRound, Check, Send } from "lucide-react";
import "./Leavepermission.css";
import api from "../api";

// Super Admin-ku mattum: endha organization data paakanum
export function OrgPicker({ orgs = [], value, onChange }) {
  if (!orgs.length) return null;
  return <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 16px", fontWeight: 600 }}>
    Organization
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #d8deea", minWidth: 220 }}>
      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  </label>;
}

const pad = (n) => String(n).padStart(2, "0");
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayName = (v) => new Date(`${v}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" });
const prettyDate = (v) => v ? new Date(v.length === 10 ? `${v}T00:00:00` : v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const initials = (name) => name.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase();
const flag = (country) => ({ india: "🇮🇳", "united states": "🇺🇸", usa: "🇺🇸", "united kingdom": "🇬🇧", uk: "🇬🇧" }[String(country).toLowerCase()] || "🌐");
const errorText = (err) => err.response?.data?.detail || (err.response ? `Error ${err.response.status}` : `Server reach aagala (${err.message})`);

function Modal({ title, close, children, className = "" }) { return <div className="lp-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}><section className={`lp-modal ${className}`} role="dialog" aria-modal="true" aria-label={title}><button className="lp-close" aria-label="Close" onClick={close}><X size={17} /></button><h2>{title}</h2>{children}</section></div>; }
function Status({ value }) { return <span className={`lp-status ${value.toLowerCase().replace(/ /g, "-")}`}>{value}</span>; }

/* fields: [name, label, type, options, required] */
function Form({ fields, initial, submit, close, busy, label = "Save" }) {
  const [v, setV] = useState(initial);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return <form className="lp-form" onSubmit={(e) => { e.preventDefault(); submit(v); }}>
    {fields.map(([k, text, type = "text", options, required]) => <label key={k}>{text}
      {type === "select" ? <select value={v[k]} onChange={set(k)} required={required}>{options.map(([value, t]) => <option key={value} value={value}>{t}</option>)}</select>
        : type === "textarea" ? <textarea value={v[k]} onChange={set(k)} />
          : <input type={type} value={v[k]} onChange={set(k)} required={required} />}
    </label>)}
    <div className="lp-modal-actions"><button type="button" className="lp-button lp-button-outline" onClick={close}>Cancel</button><button className="lp-button" disabled={busy}>{busy ? "Saving…" : label}</button></div>
  </form>;
}

function HolidaySets({ data, post, busy }) {
  const [chosenId, setChosenId] = useState(null);
  const [query, setQuery] = useState("");
  const [holidayQuery, setHolidayQuery] = useState("");
  const [sub, setSub] = useState("Holidays");
  const [picked, setPicked] = useState([]);
  const [modal, setModal] = useState(null);
  const set = data.sets.find((s) => s.id === chosenId) || data.sets[0];
  const assigned = data.assignments.filter((a) => a.setId === set?.id);
  const holidays = (set?.holidays || []).filter((h) => `${h.name} ${h.scope}`.toLowerCase().includes(holidayQuery.toLowerCase()));
  const close = () => setModal(null);
  const save = async (action, fields) => { if (await post(action, fields, "Saved.")) close(); };
  const blankSet = { name: "", country: "", region: "", year: new Date().getFullYear(), description: "" };

  return <div className="lp-holiday-grid">
    <section className="lp-card lp-set-list">
      <div className="lp-card-heading"><div><h2>Holiday Sets</h2><p>Manage holiday sets for different countries, regions or offices.</p></div></div>
      <div className="lp-filter-row"><label className="lp-search"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search holiday sets…" /></label></div>
      <div className="lp-set-items">{data.sets.filter((s) => `${s.name} ${s.country} ${s.region}`.toLowerCase().includes(query.toLowerCase())).map((s) => <button key={s.id} className={`lp-set-item ${s.id === set?.id ? "chosen" : ""}`} onClick={() => { setChosenId(s.id); setPicked([]); }}><span className="lp-flag">{flag(s.country)}</span><span className="lp-set-copy"><b>{s.name}</b><small>{[s.region, s.country, s.year].filter(Boolean).join(" · ")}</small></span><span className="lp-count">{s.holidays.length} holidays</span><ChevronRight size={14} /></button>)}</div>
      {data.can.set_create && <button className="lp-button lp-button-outline lp-full" onClick={() => setModal({ kind: "set", initial: blankSet })}><Plus size={16} /> Create Holiday Set</button>}
    </section>

    <section className="lp-card lp-set-detail">
      {!set ? <p className="lp-muted">No holiday sets yet. Create one to add holidays.</p> : <>
        <div className="lp-card-heading lp-set-heading"><div className="lp-set-title"><span className="lp-flag big">{flag(set.country)}</span><span><h2>{set.name}</h2><p className="lp-set-scope">{[set.region, set.country].filter(Boolean).join(" · ") || "All locations"}</p>{set.description && <p>{set.description}</p>}</span></div><div className="lp-actions">
          {data.can.set_update && <button className="lp-button lp-button-outline" onClick={() => setModal({ kind: "set", initial: set })}><Pencil size={14} /> Edit</button>}
          {data.can.set_update && <button className="lp-button lp-button-outline" onClick={() => setModal({ kind: "holiday", initial: { name: "", date: `${set.year}-01-01`, scope: set.region || set.country, type: "National" } })}><Plus size={15} /> Add Holiday</button>}
          {data.can.set_assign && <button className="lp-button" disabled={!set.holidays.length} onClick={() => setModal({ kind: "assign" })}><Send size={14} /> Assign Holidays</button>}
          {data.can.set_delete && <button className="lp-icon-action danger" title="Delete holiday set" onClick={() => window.confirm(`Delete ${set.name} and its assignments?`) && post("delete_set", { id: set.id }, "Holiday set deleted.")}><Trash2 size={15} /></button>}
        </div></div>
        <div className="lp-set-stats"><div><CalendarDays /><b>{set.holidays.length}</b><small>Total Holidays</small></div><div><Users /><b>{assigned.filter((a) => a.type === "Team").length}</b><small>Teams Assigned</small></div><div><UserRound /><b>{assigned.filter((a) => a.type === "Individual").length}</b><small>Employees Assigned</small></div></div>
        <div className="lp-assigned-summary"><b>Holidays Assigned To</b><span>{assigned.length ? [...new Set(assigned.map((a) => a.to))].join(", ") : "No teams or employees assigned"}</span></div>
        <div className="lp-subtabs">{[["Holidays", set.holidays.length], ["Assigned To", assigned.length]].map(([t, n]) => <button key={t} className={sub === t ? "active" : ""} onClick={() => setSub(t)}>{t} ({n})</button>)}</div>
        {sub === "Holidays" ? <>
          <div className="lp-filter-row"><label className="lp-search"><Search size={15} /><input value={holidayQuery} onChange={(e) => setHolidayQuery(e.target.value)} placeholder="Search holidays…" /></label></div>
          <div className="lp-table-wrap"><table><thead><tr><th /><th>Date</th><th>Day</th><th>Holiday Name</th><th>Scope</th><th>Type</th><th>Actions</th></tr></thead><tbody>
            {holidays.map((h) => <tr key={h.id}><td><input type="checkbox" aria-label={`Select ${h.name}`} checked={picked.includes(h.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, h.id] : picked.filter((i) => i !== h.id))} /></td><td>{prettyDate(h.date)}</td><td>{dayName(h.date)}</td><td><b>{h.name}</b></td><td>{h.scope}</td><td><span className={`lp-pill ${h.type.toLowerCase()}`}>{h.type}</span></td><td>{data.can.set_update && <button className="lp-icon-action" title="Edit holiday" onClick={() => setModal({ kind: "holiday", initial: h })}><Pencil size={14} /></button>}{data.can.set_update && <button className="lp-icon-action danger" title="Delete holiday" onClick={() => window.confirm(`Delete ${h.name}?`) && post("delete_holiday", { id: h.id }, "Holiday deleted.")}><Trash2 size={14} /></button>}</td></tr>)}
            {!holidays.length && <tr><td colSpan="7" className="lp-muted">No holidays.</td></tr>}
          </tbody></table></div>
        </> : <div className="lp-table-wrap"><table><thead><tr><th>Assigned to</th><th>Type</th><th>Holidays</th><th>Valid</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {assigned.map((a) => <tr key={a.id}><td><b>{a.to}</b><small className="lp-block">{a.note}</small></td><td>{a.type}</td><td>{a.entireSet ? "Entire set" : a.holidays}</td><td>{prettyDate(a.from)} – {prettyDate(a.until)}</td><td><Status value={a.status} /></td><td>{data.can.set_assign && <button className="lp-icon-action danger" title="Remove assignment" onClick={() => window.confirm(`Remove assignment for ${a.to}?`) && post("remove_assignment", { id: a.id }, "Assignment removed.")}><Trash2 size={14} /></button>}</td></tr>)}
          {!assigned.length && <tr><td colSpan="6" className="lp-muted">Not assigned to anyone.</td></tr>}
        </tbody></table></div>}
      </>}
    </section>

    {modal?.kind === "set" && <Modal title={modal.initial.id ? "Edit Holiday Set" : "Create Holiday Set"} close={close}><Form busy={busy} close={close} initial={modal.initial} submit={(v) => save("save_set", v)} fields={[["name", "Holiday set name", "text", null, true], ["country", "Country"], ["region", "Region / State"], ["year", "Year", "number", null, true], ["description", "Description", "textarea"]]} /></Modal>}
    {modal?.kind === "holiday" && <Modal title={modal.initial.id ? "Edit Holiday" : "Add Holiday"} close={close}><Form busy={busy} close={close} initial={modal.initial} submit={(v) => save("save_holiday", { ...v, setId: set.id })} fields={[["name", "Holiday name", "text", null, true], ["date", "Date", "date", null, true], ["scope", "Scope"], ["type", "Type", "select", ["National", "Regional", "Company"].map((x) => [x, x])]]} /></Modal>}
    {modal?.kind === "assign" && <Modal title="Assign Holidays" close={close} className="lp-holiday-assign-modal"><AssignForm data={data} set={set} picked={picked} busy={busy} close={close} submit={(v) => save("assign", v)} /></Modal>}
  </div>;
}

function AssignForm({ data, set, picked, busy, close, submit }) {
  const dates = set.holidays.map((h) => h.date).sort();
  const first = `${set.year}-01-01`, last = `${set.year}-12-31`;
  const [v, setV] = useState({ type: "Team", target: "", entireSet: !picked.length,
    from: dates[0] && dates[0] < first ? dates[0] : first,
    until: dates.length && dates[dates.length - 1] > last ? dates[dates.length - 1] : last, note: "" });
  const targets = v.type === "Team" ? data.teams : data.employees;
  return <form className="lp-form lp-holiday-assign-form" onSubmit={(e) => { e.preventDefault(); submit({ ...v, setId: set.id, holidayIds: picked }); }}>
    <fieldset><legend>Assign to *</legend>{["Team", "Individual"].map((t) => <label className="lp-radio" key={t}><input type="radio" name="assignTo" checked={v.type === t} onChange={() => setV({ ...v, type: t, target: "" })} /> {t === "Team" ? "Team" : "Individual Employee"}</label>)}</fieldset>
    <label>Select {v.type === "Team" ? "Team" : "Employee"}<select required value={v.target} onChange={(e) => setV({ ...v, target: e.target.value })}><option value="">Choose…</option>{targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <fieldset><legend>Apply for *</legend>
      <label className="lp-radio"><input type="radio" name="apply" checked={!v.entireSet} disabled={!picked.length} onChange={() => setV({ ...v, entireSet: false })} /> Selected holidays ({picked.length})</label>
      <label className="lp-radio"><input type="radio" name="apply" checked={v.entireSet} onChange={() => setV({ ...v, entireSet: true })} /> Entire holiday set</label>
    </fieldset>
    <div className="lp-inline-fields"><label>Valid From<input type="date" required value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></label><label>To<input type="date" required value={v.until} onChange={(e) => setV({ ...v, until: e.target.value })} /></label></div>
    <label>Note (optional)<textarea value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></label>
    <div className="lp-modal-actions"><button type="button" className="lp-button lp-button-outline" onClick={close}>Cancel</button><button className="lp-button" disabled={busy}><Send size={15} /> Assign</button></div>
  </form>;
}

function HolidayCalendar({ sets }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [view, setView] = useState("Month");
  const [setFilter, setSetFilter] = useState("all");
  const [selected, setSelected] = useState(key(today));
  const all = sets.flatMap((s) => s.holidays.map((h) => ({ ...h, setId: String(s.id), set: s.name })));
  const filtered = all.filter((h) => setFilter === "all" || h.setId === setFilter);
  const step = view === "Month" ? 1 : view === "Quarter" ? 3 : 12;
  const first = Math.floor(cursor.getMonth() / step) * step;
  const months = Array.from({ length: step }, (_, i) => new Date(cursor.getFullYear(), first + i, 1));
  const move = (n) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n * step, 1));
  const title = view === "Month" ? cursor.toLocaleString("en-US", { month: "long", year: "numeric" }) : view === "Quarter" ? `Q${first / 3 + 1} ${cursor.getFullYear()}` : String(cursor.getFullYear());

  return <div className="lp-calendar-layout">
    <aside className="lp-card lp-calendar-filters"><h2>Filters</h2>
      <label>Holiday Set<select value={setFilter} onChange={(e) => setSetFilter(e.target.value)}><option value="all">All Holiday Sets</option>{sets.map((s) => <option key={s.id} value={String(s.id)}>{s.name} ({s.year})</option>)}</select></label>
      <label>View</label><div className="lp-view-toggle">{["Month", "Quarter", "Year"].map((x) => <button key={x} className={view === x ? "active" : ""} onClick={() => setView(x)}>{x}</button>)}</div>
    </aside>
    <section className="lp-card lp-calendar">
      <div className="lp-calendar-head"><h2>{title}</h2><div><button className="lp-button lp-button-outline" onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(key(today)); }}>Today</button><button className="lp-icon-button" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft size={16} /></button><button className="lp-icon-button" aria-label="Next" onClick={() => move(1)}><ChevronRight size={16} /></button></div></div>
      {months.map((m) => <div key={key(m)}>
        {step > 1 && <h3>{m.toLocaleString("en-US", { month: "long" })}</h3>}
        <div className="lp-calendar-grid">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <b className="lp-weekday" key={d}>{d}</b>)}
          {Array.from({ length: 42 }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i - m.getDay() + 1)).map((d) => <button key={key(d)} onClick={() => setSelected(key(d))} className={`lp-day ${d.getMonth() !== m.getMonth() ? "muted" : ""} ${selected === key(d) ? "selected" : ""}`}><span>{d.getDate()}</span>{filtered.filter((h) => h.date === key(d)).slice(0, 1).map((h) => <i key={h.id} className="lp-marker">{h.name}</i>)}</button>)}
        </div>
      </div>)}
    </section>
    <aside className="lp-card lp-day-detail"><h3>Holidays on {prettyDate(selected)}</h3>
      {filtered.filter((h) => h.date === selected).map((h) => <div className="lp-holiday-detail" key={h.id}><i /><span><b>{h.name}</b><small>{h.set}</small></span><em>{h.type}</em></div>)}
      {!filtered.some((h) => h.date === selected) && <p className="lp-muted">No holidays on this date.</p>}
    </aside>
  </div>;
}

function Permissions({ data, post, busy }) {
  const { requests, limit } = data;
  const [active, setActive] = useState(data.isApprover ? "Approval" : "My Requests");
  const [filters, setFilters] = useState({ q: "", team: "", department: "", status: "", from: "", to: "" });
  const [selectedId, setSelectedId] = useState(null);
  const [comment, setComment] = useState("");
  const [form, setForm] = useState(null);
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const tabs = ["My Requests", ...(data.isApprover ? ["Approval"] : []), "Approved", "Rejected"];
  const rows = requests.filter((r) => (active === "My Requests" ? r.mine : active === "Approval" ? r.status === "Pending" && r.canDecide : r.status === active)
    && (!filters.team || r.team === filters.team) && (!filters.department || r.department === filters.department) && (!filters.status || r.status === filters.status)
    && (!filters.from || r.date >= filters.from) && (!filters.to || r.date <= filters.to) && `${r.name} ${r.reason} ${r.team}`.toLowerCase().includes(filters.q.toLowerCase()));
  const request = requests.find((r) => r.id === selectedId);
  const thisMonth = requests.filter((r) => r.date.startsWith(key(new Date()).slice(0, 7)));
  const count = (s) => thisMonth.filter((r) => r.status === s).length;
  const decide = async (status) => { if (await post("decide", { id: request.id, status, comment }, `${status}.`)) setSelectedId(null); };
  const blank = { date: key(new Date()), start: "", end: "", reason: data.reasons[0], details: "" };
  const unique = (field) => [...new Set(requests.map((r) => r[field]))];

  return <div className="lp-permissions">
    <div className="lp-permission-toolbar"><div className="lp-internal-tabs" role="tablist">{tabs.map((t) => <button key={t} role="tab" aria-selected={active === t} onClick={() => setActive(t)}>{t}{t === "Approval" && <b>{requests.filter((r) => r.status === "Pending" && r.canDecide).length}</b>}</button>)}</div>
      {data.can.limit && <button className="lp-button lp-button-outline" onClick={() => setForm({ kind: "limit" })}>Monthly limit: {limit} hrs</button>}
      {data.can.create && <button className="lp-button" onClick={() => setForm({ kind: "apply", initial: blank })}><Plus size={15} /> New Permission Request</button>}</div>
    <div className="lp-summary-grid">{[[Clock3, "Pending Approval", count("Pending"), "amber"], [CheckCircle2, "Approved", count("Approved"), "green"], [XCircle, "Rejected", count("Rejected"), "red"], [ClipboardList, "Total Requests", thisMonth.length, "blue"]].map(([Icon, label, value, color]) => <article className="lp-summary-card" key={label}><span className={`lp-summary-icon ${color}`}><Icon size={21} /></span><div><small>{label}</small><b>{value}</b><em>This month</em></div></article>)}</div>
    <div className={`lp-permission-workspace ${request ? "has-details" : ""}`}>
      <section className="lp-card lp-permission-list">
        <div className="lp-filter-row lp-permission-filters">
          {[["department", "Department"], ["team", "Team"], ["status", "Status"]].map(([k, label]) => <label key={k}>{label}<select value={filters[k]} onChange={set(k)}><option value="">All</option>{unique(k).map((x) => <option key={x}>{x}</option>)}</select></label>)}
          <label>Date Range<div className="lp-date-range"><input type="date" aria-label="From date" value={filters.from} onChange={set("from")} /><span>–</span><input type="date" aria-label="To date" value={filters.to} onChange={set("to")} /></div></label>
        </div>
        <label className="lp-search lp-permission-search"><Search size={16} /><input value={filters.q} onChange={set("q")} placeholder="Search by employee name, reason or keyword…" /></label>
        <div className="lp-table-wrap"><table><thead><tr><th>Employee</th><th>Department / Team</th><th>Date</th><th>Time</th><th>Duration</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {rows.map((r) => <tr key={r.id}><td><span className="lp-avatar">{initials(r.name)}</span><b>{r.name}</b><small className="lp-block">{r.code}</small></td><td><b>{r.department}</b><small className="lp-block">{r.team}</small></td><td>{prettyDate(r.date)} ({dayName(r.date)})</td><td>{r.start} – {r.end}</td><td>{r.duration} hrs</td><td>{r.reason}</td><td><Status value={r.status} /></td><td><button className="lp-button lp-button-outline small" onClick={() => { setSelectedId(r.id); setComment(r.comment); }}>View</button></td></tr>)}
          {!rows.length && <tr><td colSpan="8" className="lp-muted">No requests.</td></tr>}
        </tbody></table></div>
        <div className="lp-table-footer">{rows.length} request(s)</div>
      </section>
      {request && <aside className="lp-card lp-request-details">
        <div className="lp-card-heading"><h2>Permission Request Details</h2><button className="lp-close" aria-label="Close details" onClick={() => setSelectedId(null)}><X size={17} /></button></div>
        <div className="lp-person"><span className="lp-avatar large">{initials(request.name)}</span><span><b>{request.name}</b><small>{request.code}</small><small>{request.team} | {request.department}</small></span><Status value={request.status} /></div>
        <div className="lp-detail-list"><p><CalendarDays />Date <b>{prettyDate(request.date)} ({dayName(request.date)})</b></p><p><Clock3 />Requested Time <b>{request.start} – {request.end}</b></p><p><Clock3 />Duration <b>{request.duration} hours</b></p><p><ClipboardList />Reason <b>{request.reason}<small>{request.details}</small></b></p><p><CalendarDays />Applied On <b>{prettyDate(request.applied)}</b></p>{request.approver && <p><UserRound />Reviewed by <b>{request.approver}<small>{request.comment}</small></b></p>}</div>
        <h3>Permission used in that month</h3><div className="lp-progress"><i style={{ width: `${Math.min(100, request.used / limit * 100)}%` }} /></div><small>{Math.max(0, limit - request.used)} hours remaining <b>{request.used} / {limit} hours used</b></small>
        {request.teamAvailable && <div className="lp-availability"><CheckCircle2 /><span><b>Team Availability</b><small>{request.teamAvailable}</small></span></div>}
        {request.canDecide && request.status === "Pending" && <>{data.can.remarks && <label>Manager Comments<textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" /></label>}<div className="lp-decision-actions">{data.can.reject && <button className="lp-button reject" disabled={busy} onClick={() => decide("Rejected")}><X size={16} /> Reject</button>}<button className="lp-button changes" disabled={busy} onClick={() => decide("Changes Requested")}>Request Changes</button>{data.can.approve && <button className="lp-button approve" disabled={busy} onClick={() => decide("Approved")}><Check size={16} /> Approve</button>}</div></>}
        {request.mine && ["Pending", "Changes Requested"].includes(request.status) && <div className="lp-decision-actions">{data.can.update && <button className="lp-button lp-button-outline" onClick={() => setForm({ kind: "apply", initial: request })}><Pencil size={14} /> Edit</button>}{data.can.cancel && <button className="lp-button reject" disabled={busy} onClick={async () => window.confirm("Cancel this request?") && await post("cancel", { id: request.id }, "Request cancelled.") && setSelectedId(null)}><Trash2 size={14} /> Cancel request</button>}</div>}
      </aside>}
    </div>
    {form?.kind === "apply" && <Modal title={form.initial.id ? "Edit Permission Request" : "New Permission Request"} close={() => setForm(null)}><Form busy={busy} label="Submit Request" close={() => setForm(null)} initial={form.initial} submit={async (v) => { if (await post("apply", v, "Request submitted.")) { setForm(null); setActive("My Requests"); } }} fields={[["date", "Date *", "date", null, true], ["start", "Start Time *", "time", null, true], ["end", "End Time *", "time", null, true], ["reason", "Reason *", "select", data.reasons.map((x) => [x, x])], ["details", "Additional Details (Optional)", "textarea"]]} /></Modal>}
    {form?.kind === "limit" && <Modal title="Monthly permission limit" close={() => setForm(null)}><Form busy={busy} close={() => setForm(null)} initial={{ limit }} submit={async (v) => { if (await post("set_limit", v, "Limit saved.")) setForm(null); }} fields={[["limit", "Hours per employee per month", "number", null, true]]} /></Modal>}
  </div>;
}

export default function LeavePermission({ organizationId }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const notify = (m) => { setNotice(m); setTimeout(() => setNotice(""), 5000); };
  const [org, setOrg] = useState(organizationId || "");
  const url = org ? `leave-permission/?org=${org}` : "leave-permission/";
  useEffect(() => { api.get(url).then((r) => setData(r.data)).catch((e) => notify(errorText(e))); }, [url]);
  const post = async (action, fields, done) => {
    setBusy(true);
    try { setData((await api.post(data?.orgs?.length ? `leave-permission/?org=${data.orgId}` : "leave-permission/", { ...fields, action })).data); notify(done); return true; }
    catch (e) { notify(errorText(e)); return false; }
    finally { setBusy(false); }
  };
  const toast = notice && <div role="status" style={{ position: "fixed", right: 24, bottom: 90, zIndex: 3000, background: "#1e293b", color: "#fff", padding: "12px 18px", borderRadius: 10 }}>{notice}</div>;
  if (!data) return <main className="lp-page"><p>Loading…</p>{toast}</main>;
  const tabs = [...(data.can.holidays ? ["Holiday Sets"] : []), "Holiday Calendar", "Permissions"];
  const current = tab || tabs[0];
  return <main className="lp-page">
    <header className="lp-page-heading"><div><h1>Leave and Permissions</h1><p>Manage holiday calendars and short-duration permissions.</p></div>
      {!organizationId && data.orgs?.length > 0 && <div className="lp-org-control"><OrgPicker orgs={data.orgs} value={data.orgId} onChange={setOrg} /></div>}
    </header>
    <nav className="lp-tabs" role="tablist" aria-label="Leave and permissions">{tabs.map((t) => <button key={t} role="tab" aria-selected={current === t} onClick={() => setTab(t)}><span>{t === "Permissions" ? <Clock3 size={16} /> : <CalendarDays size={16} />}</span>{t}</button>)}</nav>
    {current === "Holiday Sets" && <HolidaySets key={data.orgId} data={data} post={post} busy={busy} />}
    {current === "Holiday Calendar" && <HolidayCalendar key={data.orgId} sets={data.sets} />}
    {current === "Permissions" && <Permissions key={data.orgId} data={data} post={post} busy={busy} />}
    {toast}
  </main>;
}
