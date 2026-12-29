import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./Timesheet.css";
import { useSearchParams } from "react-router-dom";
import EmployeeTimesheet from "./Employeetimesheet";
import Scheduler, { TeamModal } from "./Scheduler";
import http from "../api";
import { useOrganizations } from "./Orgstore";
import { usePermissionSystem } from "./permissionSystem";

async function call(url, method = "get", data) {
  try {
    // organization opened from the Organizations page: sent with every read and save
    const organization = sessionStorage.getItem("lv-active-org");
    return (await http({ url, method, data, params: organization ? { organization } : undefined })).data;
  } catch (e) {
    throw new Error(e.response?.data?.detail || e.message);
  }
}

const api = {
  setup: () => call("timesheet/setup/"),
  entries: (from, to) => call(`timesheet/entries/?from=${from}&to=${to}`),
  saveEntry: (body) => call("timesheet/entries/save/", "post", body),
  approve: (items) => call("timesheet/entries/approve/", "post", { items }),
  reset: (body) => call("timesheet/entries/reset/", "post", body),
  plans: () => call("scheduler/plans/"),
  createPlan: (body) => call("scheduler/plans/", "post", body),
  updatePlan: (id, body) => call(`scheduler/plans/${id}/`, "patch", body),
  deletePlan: (id) => call(`scheduler/plans/${id}/`, "delete"),
  ackPlan: (id) => call(`scheduler/plans/${id}/ack/`, "post"),
  saveTeam: (id, body) => call(id ? `scheduler/teams/${id}/` : "scheduler/teams/", id ? "put" : "post", body),
  deleteTeam: (id) => call(`scheduler/teams/${id}/`, "delete"),
  saveManager: (id, body) => call(id ? `scheduler/managers/${id}/` : "scheduler/managers/", id ? "put" : "post", body),
  deleteManager: (id) => call(`scheduler/managers/${id}/`, "delete"),
};

/* =====================================================================
   Timesheet — super-admin view for ANY company or team. Shifts, work types,
   departments and people all come from the `config` prop, so nothing is
   fixed to one industry. All data comes from the backend (through api.js).
   ===================================================================== */

// Always the real current date (midnight), so "today" is never treated as a future day
const NOW = new Date();
const TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
// Weeks that end before this Monday are signed off and locked
const LOCK_BEFORE = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() - ((TODAY.getDay() + 6) % 7));

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Rotational week-off pattern (0 = Sun). Week 1: Sun+Mon, Week 2: Tue, Week 3: Sat+Sun
const ROTA_OFF = [[0, 1], [2], [6, 0]];

const LABELS = { employees: "Employees", departments: "Departments", teams: "Teams" };
const NO_SHIFT = { name: "No shift assigned", workDays: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", brk: 1, desc: "Mon–Fri" };
const EMPTY = { isAdmin: false, me: "", shifts: { none: NO_SHIFT }, tasks: [], teams: [], managers: [], employees: [] };
const hueOf = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

const STATUS_OPTIONS = [
  ["all", "All statuses"],
  ["pending", "Has pending approvals"],
  ["missing", "Has missing timesheets"],
  ["leave", "Has leave"],
];

/* ---------- Helpers ---------- */
const keyOf = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
const mondayOf = (dt) => addDays(dt, -((dt.getDay() + 6) % 7));
const fmt = (h) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
};
const QUARTERS = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" };
const short = (h) => {
  const whole = Math.floor(h);
  const frac = Math.round((h - whole) * 100) / 100;
  return QUARTERS[frac] !== undefined ? `${whole}${QUARTERS[frac]}` : h.toFixed(1);
};
const daysBetween = (from, to) => {
  const out = [];
  for (let x = from; x <= to; x = addDays(x, 1)) out.push(x);
  return out;
};
const getRange = (view, anchor) =>
  view === "week"
    ? [mondayOf(anchor), addDays(mondayOf(anchor), 6)]
    : [new Date(anchor.getFullYear(), anchor.getMonth(), 1), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)];

const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
// "09:00" -> "9", "18:05" -> "6:05"; a range reads like "9 to 6"
const clock12 = (t) => { const [h, m] = t.split(":").map(Number); const h24 = h % 24; return `${String(h24 % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")}${h24 < 12 ? "AM" : "PM"}`; };
const span = (a, b) => `${clock12(a)}–${clock12(b)}`;
const stdHours = (r) => ((toMin(r.end) - toMin(r.start) + 1440) % 1440) / 60 - r.brk;
const timeRange = (r) => `${span(r.start, r.end)}${toMin(r.end) <= toMin(r.start) ? " (+1)" : ""}`;
const weekTarget = (emp) => stdHours(emp.r) * (emp.r.rota ? 5 : emp.r.workDays.length);
// Employee ID shown under the name (use `code` from your API if you have one, e.g. "EMP001")
const empCode = (e) => e.code || "—";
// hours between clock in and clock out, minus break
const hoursOf = (inT, outT, brk) => Math.max(0, ((toMin(outT) - toMin(inT) + 1440) % 1440) / 60 - (Number(brk) || 0));
// starting values of the edit form for one employee-day
const formFrom = (info, emp) => ({
  inT: info.inT || emp.r.start,
  outT: info.outT || emp.r.end,
  brk: info.brk != null ? info.brk : emp.r.brk,
  shS: info.shS || emp.r.start,
  shE: info.shE || emp.r.end,
  std: String(Math.round((info.std != null ? info.std : stdHours(emp.r)) * 100) / 100),
});
/** One employee-day, built from the saved entry, shift, leave and holidays */
function getDayInfo(date, emp, entry) {
  const r = emp.r;
  const k = keyOf(date);
  if (entry && entry.inT && entry.outT) {
    return {
      ...entry, type: "work", shS: entry.shS || undefined, shE: entry.shE || undefined,
      works: (entry.works || []).map((w) => ({ ...w, hours: Number(w.hours) || 0, taskIdx: Math.max(0, emp.tasks.indexOf(w.task)) })),
    };
  }
  if (emp.holidays[k]) return { type: "holiday", label: emp.holidays[k] };
  const weekNo = Math.floor((mondayOf(date) - new Date(2026, 0, 5)) / 6048e5);
  const isOff = r.rota
    ? ROTA_OFF[(((weekNo + emp.rotaOffset) % 3) + 3) % 3].includes(date.getDay())
    : !r.workDays.includes(date.getDay());
  if (isOff) return { type: "off" };
  if (emp.leaves.includes(k)) return { type: "leave" };
  return { type: date > TODAY ? "scheduled" : "missing", std: stdHours(r) };
}

function calcTotals(from, to, emp, infoOf) {
  const t = { total: 0, calc: 0, regular: 0, ot: 0, leave: 0, off: 0, holiday: 0, missing: 0, workDays: 0, pending: 0 };
  daysBetween(from, to).forEach((day) => {
    const i = infoOf(day, emp);
    if (i.type === "work") {
      t.total += i.hours; t.calc += i.calcHours != null ? i.calcHours : i.hours; t.regular += i.std; t.ot += i.ot; t.workDays++;
      if (i.status === "Pending") t.pending++;
    } else if (i.type === "leave") t.leave++;
    else if (i.type === "off") t.off++;
    else if (i.type === "holiday") t.holiday++;
    else if (i.type === "missing") t.missing++;
  });
  const base = t.workDays + t.leave + t.missing;
  t.attendance = base ? Math.round((100 * (t.workDays + t.leave)) / base) : 100;
  return t;
}

const sumTotals = (list) =>
  list.reduce((a, t) => {
    Object.keys(t).forEach((k) => { if (k !== "attendance") a[k] = (a[k] || 0) + t[k]; });
    return a;
  }, {});
const attendanceOf = (a) => {
  const base = (a.workDays || 0) + (a.leave || 0) + (a.missing || 0);
  return base ? Math.round((100 * ((a.workDays || 0) + (a.leave || 0))) / base) : 100;
};

/* ---------- Small components ---------- */
const Avatar = ({ emp }) => (
  <span className="ts-av" style={{ "--h": hueOf(emp.id) }}>{emp.name.slice(0, 2).toUpperCase()}</span>
);

function Kpi({ label, value, sub, icon, tone, children }) {
  return (
    <div className={`ts-kpi ts-kpi--${tone}`}>
      <span className="ts-kic" aria-hidden="true">{icon}</span>
      <small>{label}</small>
      <b>{value}</b>
      {sub && <span>{sub}</span>}
      {children}
    </div>
  );
}

/* Status text shared by the compact box and the detail popup */
const statusOf = (info) => {
  switch (info.type) {
    case "work": return info.status === "Approved" ? { kind: "ok", text: "Approved" } : { kind: "pend", text: "Pending approval" };
    case "scheduled": return { kind: "scheduled", text: "Scheduled" };
    case "missing": return { kind: "missing", text: "No timesheet" };
    case "leave": return { kind: "leave", text: SHOW.leave ? "On leave" : "Hidden" };
    case "holiday": return { kind: "hol", text: SHOW.leave ? `Holiday: ${info.label}` : "Hidden" };
    default: return { kind: "off", text: "Week off" };
  }
};
const longDate = (day) => `${DAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`;

/* One COMPACT day box in the weekly view: only hours + status. Click it for everything else. */
function DayCell({ info, day, emp, onOpen }) {
  const open = () => onOpen(emp.id, day);
  const aria = `${emp.name}, ${longDate(day)}: ${statusOf(info).text}. Click for details`;
  if (info.type === "off") return <button type="button" className="ts-dc ts-dc--off" onClick={open} aria-label={aria}>Off</button>;
  if (info.type === "leave") return <button type="button" className="ts-dc ts-dc--leave" onClick={open} aria-label={aria}>Leave</button>;
  if (info.type === "holiday") return <button type="button" className="ts-dc ts-dc--hol" onClick={open} aria-label={aria}>Holiday</button>;

  if (info.type === "missing") return <button type="button" className="ts-dc ts-dc--missing" onClick={open} aria-label={aria} title="Click for details">Missing</button>;

  const { kind } = statusOf(info);
  const statusText = { ok: "Approved", pend: "Pending", scheduled: "Scheduled", missing: "Missing" }[kind];
  const time = info.type === "work" ? span(info.inT, info.outT) : info.type === "scheduled" ? span(emp.r.start, emp.r.end) : "—";
  return (
    <button type="button" className={`ts-dc ts-dc--${kind}`} onClick={open} aria-label={aria} title="Click for details">
      <span className="ts-hours ts-clock">{time}</span>
      <span className="ts-st">{statusText}{info.type === "work" && info.edited ? " ✎" : ""}{info.type === "work" && info.notes ? " 📝" : ""}</span>
    </button>
  );
}

/* Popup with the FULL details of one employee-day. Opens when any day box is clicked.
   Work / missing days can be edited here: clock in, clock out and break. "Work done" is a typed note. */
function DayDetail({ emp, day, info, locked, onClose, onApprove, onSave, onReset, canUpdate, canCreate, canApprove }) {
  const { hasPermission } = usePermissionSystem();
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const r = emp.r;
  const st = statusOf(info);
  const std = info.std != null ? info.std : stdHours(r);
  const isShiftDay = ["work", "scheduled", "missing"].includes(info.type);
  const canEdit = !locked && (info.type === "missing" ? canCreate : canUpdate) && (info.type === "work" || info.type === "missing");

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [notes, setNotes] = useState(info.notes || "");
  const [err, setErr] = useState("");
  const uid = () => Math.random().toString(36).slice(2, 9);
  const withIds = (l) => (l || []).map((x) => ({ id: x.id || uid(), k: x.k, v: x.v }));
  const [extra, setExtra] = useState(() => withIds(info.extra)); // custom fields: [{ id, k: label, v: value }]
  const [open, setOpen] = useState([]); // which rows are currently turned into inputs
  const isOpen = (key) => open.includes(key);
  const cleanExtra = () => extra.map((x) => ({ k: x.k.trim(), v: x.v.trim() })).filter((x) => x.k);
  const notesDirty = notes !== (info.notes || "") || JSON.stringify(cleanExtra()) !== JSON.stringify(info.extra || []);
  const canAdd = canEdit && hasPermission("timesheets.fields.manage") && (info.type === "work" || info.type === "missing");

  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));
  // Pencil / Add field: turn the clicked row(s) into inputs. Clicking another pencil opens that one too.
  const beginEdit = (keys = [], addBlank = false) => {
    let list = editing ? extra : withIds(info.extra);
    let ks = keys;
    if (addBlank) { const nx = { id: uid(), k: "", v: "" }; list = [...list, nx]; ks = [...ks, `x${nx.id}`]; }
    if (!editing) { setForm(formFrom(info, emp)); setErr(""); setEditing(true); }
    setExtra(list);
    setOpen((o) => [...new Set([...(editing ? o : []), ...ks])]);
  };
  const cancelEdit = () => { setEditing(false); setOpen([]); setExtra(withIds(info.extra)); setErr(""); };
  const reset = () => { onReset(emp, day); setNotes(""); setExtra([]); setOpen([]); setEditing(false); setErr(""); };

  const live = editing ? hoursOf(form.inT, form.outT, form.brk) : info.hours;
  const liveOt = Math.max(0, live - (editing ? Number(form.std) || 0 : std));

  const save = async () => {
    const f = editing ? form : formFrom(info, emp);
    if (!f.inT || !f.outT) return setErr("Enter both clock in and clock out.");
    if (!(Number(f.brk) >= 0)) return setErr("Break must be 0 or more hours.");
    if (!f.shS || !f.shE) return setErr("Enter both shift start and shift end.");
    if (!(Number(f.std) >= 0)) return setErr("Standard hours must be 0 or more.");
    const ok = await onSave(emp, day, {
      inT: f.inT, outT: f.outT, brk: Number(f.brk), shS: f.shS, shE: f.shE, std: f.std,
      notes: notes.trim(), extra: cleanExtra(),
    });
    if (!ok) return;
    setEditing(false); setOpen([]); setErr("");
  };

  const brkNow = info.brk != null ? info.brk : r.brk;
  const shiftNow = info.shS ? timeRange({ start: info.shS, end: info.shE }) : timeRange(r);
  const inp = (key, node) => (isOpen(key) ? node : null);
  const rows = [];
  rows.push(["Shift time",
    inp("shift", <span key="s" className="ts-pair"><input className="ts-in" type="time" value={form ? form.shS : ""} onChange={(e) => setF({ shS: e.target.value })} /><i>–</i><input className="ts-in" type="time" value={form ? form.shE : ""} onChange={(e) => setF({ shE: e.target.value })} /></span>)
      || (editing ? timeRange({ start: form.shS, end: form.shE }) : shiftNow),
    ["shift"]]);
  rows.push([isOpen("brk") ? "Break (hours)" : "Break",
    inp("brk", <input key="b" className="ts-in" type="number" min="0" step="0.25" value={form ? form.brk : ""} onChange={(e) => setF({ brk: e.target.value })} />)
      || `${editing ? form.brk : brkNow}h`,
    ["brk"]]);
  rows.push(["Standard hours",
    inp("std", <input key="sh" className="ts-in" type="number" min="0" step="0.25" value={form ? form.std : ""} onChange={(e) => setF({ std: e.target.value })} />)
      || fmt(editing ? Number(form.std) || 0 : std),
    ["std"]]);
  if (info.type === "work" || info.type === "missing" || editing) {
    rows.push(["Clock in",
      inp("in", <input key="i" className="ts-in" type="time" value={form ? form.inT : ""} onChange={(e) => setF({ inT: e.target.value })} />)
        || (editing ? clock12(form.inT) : info.type === "work" ? clock12(info.inT) : "—"),
      ["in"]]);
    rows.push(["Clock out",
      inp("out", <input key="o" className="ts-in" type="time" value={form ? form.outT : ""} onChange={(e) => setF({ outT: e.target.value })} />)
        || (editing ? clock12(form.outT) : info.type === "work" ? clock12(info.outT) : "—"),
      ["out"]]);
    if (editing) rows.push(["Hours worked", fmt(live)]);
    if (editing || info.type === "work") rows.push(["Overtime", !SHOW.ot ? "Hidden" : (editing ? liveOt : info.ot) > 0 ? `+${fmt(editing ? liveOt : info.ot)}` : "None", ["in", "out"]]);
  }
  if (emp.teamName) rows.push();

  const shown = isShiftDay ? rows : rows.filter(([k]) => k === "Department" || k === "Shift" || k === "Team");

  return (
    <div className="ts-ov" onClick={onClose}>
      <div className="ts-modal" role="dialog" aria-modal="true" aria-label={`${emp.name} timesheet for ${longDate(day)}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ts-x" onClick={onClose} aria-label="Close">×</button>
        <div className="ts-md-head">
          <Avatar emp={emp} />
          <div>
            <b>{emp.name}</b>
            <small>{empCode(emp)} · {emp.role} · {emp.dept}</small>
          </div>
        </div>
        <div className="ts-md-date">{longDate(day)}</div>
        <span className={`ts-pill ts-pill--${st.kind}`}>{st.text}</span>
        {info.edited && <span className="ts-pill ts-pill--pend ts-pill--edited">✎ Edited</span>}

        {canAdd && (
          <div className="ts-md-tools">
            <button type="button" className="ts-addf" onClick={() => beginEdit([], true)}><span aria-hidden="true">＋</span> Add field</button>
          </div>
        )}

        <dl className="ts-md-rows">
          {shown.map(([k, v, pen]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}{pen && canEdit && !pen.every(isOpen) && <button type="button" className="ts-pen" aria-label={`Edit ${k}`} onClick={() => beginEdit(pen)}>✎</button>}</dd>
            </div>
          ))}
          {isShiftDay && extra.map((x) => (
            isOpen(`x${x.id}`) ? (
              <div key={`x${x.id}`} className="ts-xf-row ts-xf-row--in">
                <input className="ts-in ts-in--l" autoFocus={!x.k} placeholder="Field name" maxLength={30} value={x.k} onChange={(e) => setExtra((a) => a.map((y) => (y.id === x.id ? { ...y, k: e.target.value } : y)))} />
                <input className="ts-in ts-in--v" placeholder="Value" maxLength={60} value={x.v} onChange={(e) => setExtra((a) => a.map((y) => (y.id === x.id ? { ...y, v: e.target.value } : y)))} />
                <button type="button" className="ts-xf-del" aria-label="Remove field" onClick={() => { setExtra((a) => a.filter((y) => y.id !== x.id)); setOpen((o) => o.filter((q) => q !== `x${x.id}`)); }}>×</button>
              </div>
            ) : x.k && (
              <div key={`x${x.id}`}>
                <dt>{x.k}</dt>
                <dd>{x.v}{canAdd && <button type="button" className="ts-pen" aria-label={`Edit ${x.k}`} onClick={() => beginEdit([`x${x.id}`])}>✎</button>}</dd>
              </div>
            )
          ))}
        </dl>

        {info.type === "missing" && !editing && <p className="ts-md-note">No timesheet was filled for this day.</p>}

        {(info.type === "work" || editing) && (
          <div className="ts-md-notes">
            <h4>Work done</h4>
            <textarea
              rows={4} maxLength={500} value={notes} disabled={!canEdit}
              placeholder={canEdit ? "Type the work done for this day…" : "No notes"}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        )}

        {err && <p className="ts-md-err" role="alert">{err}</p>}

        {editing ? (
          <div className="ts-md-acts">
            <button type="button" className="ts-btn" onClick={cancelEdit}>Cancel</button>
            {canEdit && <button type="button" className="ts-btn ts-btn--pri" onClick={save}>Save changes</button>}
          </div>
        ) : (
          canEdit && (
            <div className="ts-md-acts">
              {info.type === "missing" && <button type="button" className="ts-btn" onClick={() => beginEdit(["in", "out"])}>＋ Fill timesheet</button>}
              {info.type === "work" && notesDirty && <button type="button" className="ts-btn ts-btn--pri" onClick={save}>Save note</button>}
            </div>
          )
        )}
        {!editing && info.edited && canEdit && hasPermission("timesheets.reset") && <button type="button" className="ts-link" onClick={reset}>Reset to calculated hours</button>}

        {info.type === "work" && info.status === "Pending" && !editing && (
          locked
            ? <p className="ts-md-note">🔒 This week is signed off and locked.</p>
            : canApprove && <button type="button" className="ts-btn ts-btn--pri ts-md-act" onClick={() => onApprove(emp, day)}>Approve this day</button>
        )}
      </div>
    </div>
  );
}

/* One pending day inside the "Approve N days" popup. Edit works right here (no second popup). */
function ReviewDay({ emp, day, info, onApprove, onSave, canUpdate, canApprove }) {
  const r = emp.r;
  const std = info.std != null ? info.std : stdHours(r);
  const brkNow = info.brk != null ? info.brk : r.brk;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [notes, setNotes] = useState(info.notes || "");
  const [err, setErr] = useState("");
  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));
  const startEdit = () => { setForm(formFrom(info, emp)); setNotes(info.notes || ""); setErr(""); setEditing(true); };
  const cancel = () => { setEditing(false); setErr(""); };
  const save = async () => {
    if (!form.inT || !form.outT) return setErr("Enter both clock in and clock out.");
    if (!(Number(form.brk) >= 0)) return setErr("Break must be 0 or more hours.");
    if (!(await onSave(emp, day, { inT: form.inT, outT: form.outT, brk: Number(form.brk), notes: notes.trim() }))) return;
    setEditing(false); setErr("");
  };

  const live = editing ? hoursOf(form.inT, form.outT, form.brk) : info.hours;
  const liveOt = Math.max(0, live - std);
  const rows = editing
    ? [
        ["Shift time", timeRange(r)],
        ["Break (hours)", <input key="b" className="ts-in" type="number" min="0" step="0.25" value={form.brk} onChange={(ev) => setF({ brk: ev.target.value })} />],
        ["Standard hours", fmt(std)],
        ["Clock in", <input key="i" className="ts-in" type="time" value={form.inT} onChange={(ev) => setF({ inT: ev.target.value })} />],
        ["Clock out", <input key="o" className="ts-in" type="time" value={form.outT} onChange={(ev) => setF({ outT: ev.target.value })} />],
        ["Hours worked", fmt(live)],
        ["Overtime", !SHOW.ot ? "Hidden" : liveOt > 0 ? `+${fmt(liveOt)}` : "None"],
      ]
    : [
        ["Shift time", timeRange(r)],
        ["Break", `${brkNow}h`],
        ["Standard hours", fmt(std)],
        ["Clock in", clock12(info.inT)],
        ["Clock out", clock12(info.outT)],
        ["Overtime", !SHOW.ot ? "Hidden" : SHOW.ot && info.ot > 0 ? `+${fmt(info.ot)}` : "None"],
      ];

  return (
    <section className="ts-rv-day">
      <div className="ts-md-date">{longDate(day)}</div>
      <span className="ts-pill ts-pill--pend">Pending approval</span>
      {info.edited && <span className="ts-pill ts-pill--pend ts-pill--edited">✎ Edited</span>}
      <dl className="ts-md-rows">
        {rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>
      <div className="ts-md-notes">
        <h4>Work done</h4>
        <textarea
          rows={3} maxLength={500} disabled={!editing}
          value={editing ? notes : (info.notes || "")}
          placeholder={editing ? "Type the work done for this day…" : "No notes"}
          onChange={(ev) => setNotes(ev.target.value)}
        />
      </div>
      {err && <p className="ts-md-err" role="alert">{err}</p>}
      <div className="ts-md-acts">
        {editing ? (
          <>
            <button type="button" className="ts-btn" onClick={cancel}>Cancel</button>
            {canUpdate && <button type="button" className="ts-btn ts-btn--pri" onClick={save}>Save changes</button>}
          </>
        ) : (
          <>
            {canUpdate && <button type="button" className="ts-btn" onClick={startEdit}>✎ Edit</button>}
            {canApprove && <button type="button" className="ts-btn ts-btn--pri" onClick={() => onApprove(emp, day)}>Approve this day</button>}
          </>
        )}
      </div>
    </section>
  );
}

/* Popup for the "Approve N days" button: every pending day of that employee, same layout as the single-day popup. */
function ReviewDays({ emp, days, infoOf, onApprove, onApproveAll, onSave, onClose, canUpdate, canApprove }) {
  const { hasPermission } = usePermissionSystem();
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="ts-ov" onClick={onClose}>
      <div className="ts-modal ts-modal--rv" role="dialog" aria-modal="true" aria-label={`${emp.name} pending days`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ts-x" onClick={onClose} aria-label="Close">×</button>
        <div className="ts-md-head">
          <Avatar emp={emp} />
          <div>
            <b>{emp.name}</b>
            <small>{empCode(emp)} · {emp.role} · {emp.dept}</small>
          </div>
        </div>

        <div className="ts-rv-list">
          {days.map((day) => (
            <ReviewDay key={keyOf(day)} emp={emp} day={day} info={infoOf(day, emp)} onApprove={onApprove} onSave={onSave} canUpdate={canUpdate} canApprove={canApprove} />
          ))}
        </div>

        {days.length > 1 && canApprove && (
          <button type="button" className="ts-btn ts-btn--pri ts-md-act" disabled={!hasPermission("timesheets.approve.bulk")} onClick={() => onApproveAll(emp)}>
            Approve all {days.length} days
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Weekly: one row per employee, one box per day, coverage on top ---------- */
function WeekView({ list, totals, from, to, infoOf, onPick, onReview, onOpen, canApprove }) {
  const days = daysBetween(from, to);
  const locked = to < LOCK_BEFORE;
  const todayKey = keyOf(TODAY);

  const cover = days.map((day) => {
    const c = { work: 0, leave: 0, off: 0, hol: 0 };
    list.forEach((e) => {
      const t = infoOf(day, e).type;
      if (t === "leave") c.leave++;
      else if (t === "off") c.off++;
      else if (t === "holiday") c.hol++;
      else c.work++;
    });
    return c;
  });
  const pct = (n) => `${(100 * n) / list.length}%`;

  return (
    <div className="ts-scroll">
      <div className="ts-weekgrid">
        {locked && <div className="ts-lock">🔒 This week is signed off and locked. Approvals are disabled.</div>}

        <div className="ts-line ts-line--head">
          <div className="ts-sticky ts-corner">{list.length} {list.length === 1 ? "person" : "people"}</div>
          {days.map((day, i) => (
            <div key={keyOf(day)} className={`ts-dh ${keyOf(day) === todayKey ? "is-today" : ""}`}>
              <span className="ts-dh-top"><b>{DAYS[day.getDay()]}</b> {day.getDate()} {MONTHS[day.getMonth()].slice(0, 3)}</span>
              <span className="ts-mix" aria-hidden="true">
                <i style={{ width: pct(cover[i].work), background: "var(--ts-ok)" }} />
                <i style={{ width: pct(cover[i].leave), background: "var(--ts-lv)" }} />
                <i style={{ width: pct(cover[i].hol), background: "var(--ts-hol)" }} />
                <i style={{ width: pct(cover[i].off), background: "var(--ts-line)" }} />
              </span>
              <small>{SHOW.leave && cover[i].hol ? "Holiday" : `${cover[i].work} working`}</small>
              <small>{SHOW.leave ? cover[i].leave : "—"} leave · {cover[i].off} off</small>
            </div>
          ))}
          <div className="ts-dh"><span className="ts-dh-top"><b>Week total</b></span></div>
        </div>

        {list.map((e, n) => {
          const t = totals[n];
          const target = weekTarget(e);
          const fill = Math.min(100, Math.round((100 * t.total) / target));
          return (
            <div className="ts-line" key={e.id}>
              <div className="ts-sticky ts-who">
                <Avatar emp={e} />
                <div>
                  <button className="ts-name" onClick={() => onPick(e.id)}>{e.name}</button>
                  <small className="ts-eid">{empCode(e)}{e.org ? ` · ${e.org}` : ""}</small>
                  <small className="ts-hrs" title="Calculated / Current">
                    <b>{fmt(t.calc)}</b> / <b className={Math.abs(t.calc - t.total) > 0.01 ? "is-edited" : ""}>{fmt(t.total)}</b>
                  </small>
                </div>
              </div>
              {days.map((day) => <DayCell key={keyOf(day)} info={infoOf(day, e)} day={day} emp={e} onOpen={onOpen} />)}
              <div className="ts-tot">
                <span className="ts-tot-top">
                  <b>{fmt(t.total)}</b><span className="ts-of">of {fmt(target)}</span>
                  {!locked && t.pending > 0 && canApprove && (
                    <button className="ts-approve" onClick={() => onReview(e.id)}>
                      Approve {t.pending} {t.pending === 1 ? "day" : "days"}
                    </button>
                  )}
                </span>
                <span className="ts-prog"><i style={{ width: `${fill}%` }} /></span>
                <span className="ts-tot-bot">
                  <span className="ts-meta">{!SHOW.ot ? "OT hidden" : t.ot > 0 ? `OT ${fmt(t.ot)}` : "No OT"} · {SHOW.leave ? t.leave : "—"} leave</span>
                  {t.missing > 0 && <span className="ts-badge ts-missing">{t.missing} missing</span>}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Monthly (a): team grid — everyone, every day, one screen ---------- */
function GridCell({ info, isToday }) {
  const today = isToday ? " is-today" : "";
  switch (info.type) {
    case "work": {
      const cls = info.status === "Pending" ? "pend" : SHOW.ot && info.ot > 0 ? "ot" : "ok";
      return <span className={`ts-g ts-g--${cls}${today}`}>{short(info.hours)}</span>;
    }
    case "off": return <span className={`ts-g ts-g--off${today}`} />;
    case "leave": return <span className={`ts-g ts-g--leave${today}`}>L</span>;
    case "holiday": return <span className={`ts-g ts-g--hol${today}`}>H</span>;
    case "missing": return <span className={`ts-g ts-g--miss${today}`}>!</span>;
    default: return <span className={`ts-g ts-g--sch${today}`}>·</span>;
  }
}

const cellTitle = (day, info) => {
  const base = `${DAYS[day.getDay()]} ${day.getDate()} ${MONTHS[day.getMonth()].slice(0, 3)}`;
  const label = {
    work: `${info.inT ? `${span(info.inT, info.outT)}, ` : ""}${fmt(info.hours || 0)} worked${SHOW.ot && info.ot > 0 ? ` (+${fmt(info.ot)} OT)` : ""} · ${info.status}`,
    off: "Week off", leave: SHOW.leave ? "On leave" : "Hidden", holiday: SHOW.leave ? `Holiday: ${info.label}` : "Hidden",
    missing: "No timesheet", scheduled: "Scheduled",
  }[info.type];
  return `${base} — ${label}`;
};

function TeamGrid({ list, totals, from, to, infoOf, onPick, onOpen, showTeam }) {
  const days = daysBetween(from, to);
  const todayKey = keyOf(TODAY);
  const onDuty = days.map((day) => list.filter((e) => ["work", "scheduled", "missing"].includes(infoOf(day, e).type)).length);

  return (
    <div className="ts-scroll">
      {/* name column and totals column stay pinned; only the days scroll if the screen is narrow */}
      <div className="ts-mgrid" style={{ "--dcols": `repeat(${days.length}, minmax(34px, 1fr))`, minWidth: 180 + days.length * 37 + 240 }}>
        <div className="ts-mrow ts-mrow--head">
          <div className="ts-sticky ts-mname ts-corner">Name</div>
          <div className="ts-mdays">
            {days.map((day) => (
              <div key={keyOf(day)} className={`ts-gh ${keyOf(day) === todayKey ? "is-today" : ""}`}>
                <small>{DAYS[day.getDay()][0]}</small>{day.getDate()}
              </div>
            ))}
          </div>
          <div className="ts-mtot ts-mtot--head"><span>Hours</span><span>OT</span><span>Leave</span><span>Att.</span></div>
        </div>

        {list.map((e, n) => (
          <div className="ts-mrow" key={e.id}>
            <div className="ts-sticky ts-mname ts-who ts-who--sm">
              <Avatar emp={e} />
              <div>
                <button className="ts-name" onClick={() => onPick(e.id)}>{e.name}</button>
                <small>{showTeam ? e.teamName : e.role}{e.org ? ` · ${e.org}` : ""}</small>
              </div>
            </div>
            <div className="ts-mdays">
              {days.map((day) => {
                const info = infoOf(day, e);
                return <button type="button" key={keyOf(day)} title={cellTitle(day, info)} className="ts-gwrap" onClick={() => onOpen(e.id, day)}><GridCell info={info} isToday={keyOf(day) === todayKey} /></button>;
              })}
            </div>
            <div className="ts-mtot">
              <b>{fmt(totals[n].total)}</b>
              <span className="ts-ot-t">{SHOW.ot && totals[n].ot > 0 ? fmt(totals[n].ot) : "—"}</span>
              <span>{SHOW.leave ? `${totals[n].leave}d` : "—"}</span>
              <span>{totals[n].attendance}%</span>
            </div>
          </div>
        ))}

        <div className="ts-mrow ts-mrow--foot">
          <div className="ts-sticky ts-mname ts-corner">On duty</div>
          <div className="ts-mdays">
            {onDuty.map((c, i) => <div key={i} className="ts-gh">{c}</div>)}
          </div>
          <div className="ts-mtot" />
        </div>
      </div>
    </div>
  );
}

/* ---------- Monthly (b): one calendar per employee ---------- */
function DayTag({ info }) {
  switch (info.type) {
    case "work":
      return (
        <div className={`ts-tag ${info.status === "Approved" ? "ts-tag--ok" : "ts-tag--pend"}`}>
          <b className="ts-clock">{span(info.inT, info.outT)}</b>
          <small>{fmt(info.hours)}{SHOW.ot && info.ot > 0 ? ` (+${fmt(info.ot)} OT)` : ""} · {info.status}</small>
        </div>
      );
    case "off": return <div className="ts-tag ts-tag--off">Week off</div>;
    case "leave": return <div className="ts-tag ts-tag--leave">On leave</div>;
    case "holiday": return <div className="ts-tag ts-tag--hol"><b>Holiday</b><small>{info.label}</small></div>;
    case "scheduled": return <div className="ts-tag ts-tag--sch">Scheduled</div>;
    case "missing": return <div className="ts-tag ts-tag--miss">No timesheet</div>;
    default: return null;
  }
}

function MonthCalendar({ emp, from, to, infoOf, onOpen }) {
  const weeks = [];
  for (let s = mondayOf(from); s <= to; s = addDays(s, 7)) weeks.push(daysBetween(s, addDays(s, 6)));
  return (
    <div className="ts-scroll">
      <div className="ts-cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((n) => <div key={n} className="ts-h">{n}</div>)}
        <div className="ts-h">Week</div>
        {weeks.map((w) => {
          const weekTotal = w.reduce((s, day) => {
            const i = infoOf(day, emp);
            return day.getMonth() === from.getMonth() && i.type === "work" ? s + i.hours : s;
          }, 0);
          return (
            <React.Fragment key={keyOf(w[0])}>
              {w.map((day) => {
                const inMonth = day.getMonth() === from.getMonth();
                return (
                  <div key={keyOf(day)} className={`ts-cell ${inMonth ? "ts-cell--click" : "is-out"} ${keyOf(day) === keyOf(TODAY) ? "is-today" : ""}`}
                    {...(inMonth ? { role: "button", tabIndex: 0, onClick: () => onOpen(emp.id, day), onKeyDown: (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); onOpen(emp.id, day); } } } : {})}>
                    <span className="ts-n">{day.getDate()}</span>
                    {inMonth && <DayTag info={infoOf(day, emp)} />}
                  </div>
                );
              })}
              <div className="ts-wk">{fmt(weekTotal)}</div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

function MonthCalendars({ list, totals, from, to, infoOf, onPick, onOpen }) {
  return list.map((e, n) => (
    <section key={e.id} className="ts-emp">
      <div className="ts-pf">
        <Avatar emp={e} />
        {list.length > 1 ? <button className="ts-name" onClick={() => onPick(e.id)}>{e.name}</button> : <b>{e.name}</b>}
        <span className="ts-chip">{e.role}, {e.dept}</span>
        <span className="ts-chip">{e.r.name} {timeRange(e.r)} ({e.r.desc})</span>
        <span className="ts-chip">{fmt(totals[n].total)} worked</span>
        <span className="ts-chip">OT {SHOW.ot ? fmt(totals[n].ot) : "—"}</span>
        <span className="ts-chip">Attendance {totals[n].attendance}%</span>
      </div>
      <MonthCalendar emp={e} from={from} to={to} infoOf={infoOf} onOpen={onOpen} />
    </section>
  ));
}

/* ---------- Main page ---------- */
// myEmployeeId = the logged-in user (from your session). onAddTimesheet = what the "+ Add Timesheet" button should do.
// config.teams = [{ id, name, lead }]  and every employee has `team: <team id>`.  No teams in config = old single-list page.
// The page is chosen from the sidebar:  /timesheet?tab=scheduler  (default)  |  /timesheet?tab=timesheet
// role = "superadmin" | "employee". If you don't pass it, it follows the "Signed in as" dropdown of the sidebar.
const ROLE_KEY = "lv-role";
const readRole = () => {
  try { return localStorage.getItem(ROLE_KEY) === "Employee" ? "employee" : "superadmin"; } catch (err) { return "superadmin"; }
};

// what the signed-in person may see (set from permissions on every render)
const SHOW = { ot: true, leave: true };

export default function Timesheet({ onAddTimesheet, tab: tabProp }) {
  const { hasPermission, setActiveOrganization } = usePermissionSystem();
  SHOW.ot = hasPermission("timesheets.view.overtime");
  SHOW.leave = hasPermission("timesheets.view.leave");
  const showLeave = SHOW.leave;
  useEffect(() => {
    if (showLeave) return undefined;
    const style = document.createElement("style");
    style.textContent = ".ts-dc--leave,.ts-dc--hol,.ts-g--leave,.ts-g--hol,.ts-tag--leave,.ts-tag--hol{visibility:hidden}";
    document.head.appendChild(style);
    return () => style.remove();
  }, [showLeave]);
  const [sp] = useSearchParams();
  const tab = tabProp || sp.get("tab") || "scheduler"; // Scheduler is the first page that opens
  const [showMine, setShowMine] = useState(false); // "My Timesheet" opens inside this page
  useEffect(() => setShowMine(false), [tab]); // sidebar click always goes back to Scheduler / Timesheets
  const [data, setData] = useState(EMPTY);
  const [entries, setEntries] = useState({});
  const [plans, setPlans] = useState([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const reload = useCallback(async () => {
    const [s, p] = await Promise.all([api.setup(), api.plans()]);
    setData(s); setPlans(p); setReady(true);
  }, []);
  useEffect(() => { reload().catch((e) => setLoadError(e.message)); }, [reload]);
  // run a change, show the server's message if it fails
  const run = async (fn) => {
    try { await fn(); return true; } catch (e) { window.alert(e.message); return false; }
  };
  const { teams, employees: people } = data;
  const config = useMemo(() => ({ shifts: data.shifts, tasks: data.tasks }), [data]);
  const [organizations] = useOrganizations();
  const [org, setOrg] = useState("all");
  const [teamModal, setTeamModal] = useState(null); // null = closed, { team } = open (team null = create new)
  const hasTeams = teams.length > 0;
  const [teamId, setTeamId] = useState("all");
  const [view, setView] = useState("week");
  const [layout, setLayout] = useState("grid"); // monthly: "grid" | "calendar"
  const [anchor, setAnchor] = useState(TODAY);
  const [dept, setDept] = useState("all");
  const [empId, setEmpId] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState(null); // { empId, day } of the clicked box
  const [reviewId, setReviewId] = useState(null); // empId whose "Approve N days" popup is open

  const labels = LABELS;
  const emps = useMemo(
    () => people.map((e) => ({
      ...e,
      r: config.shifts[e.rule] || NO_SHIFT,
      tasks: config.tasks,
      teamName: (teams.find((t) => t.id === e.team) || {}).name || "No team",
    })),
    [config, people, teams]
  );
  const [from, to] = useMemo(() => getRange(view, anchor), [view, anchor]);
  const infoOf = useCallback((day, e) => getDayInfo(day, e, entries[`${e.id}:${keyOf(day)}`]), [entries]);
  const put = (list) => setEntries((prev) => {
    const next = { ...prev };
    list.forEach((x) => { next[`${x.employee}:${x.date}`] = x; });
    return next;
  });
  useEffect(() => {
    let live = true;
    api.entries(keyOf(mondayOf(from)), keyOf(addDays(mondayOf(to), 6)))
      .then((list) => { if (live) put(list); })
      .catch((e) => { if (live) setLoadError(e.message); });
    return () => { live = false; };
  }, [from, to, showMine]); // reload after returning from My Timesheet

  // people of the team that is open ("all" = everybody)
  const scoped = useMemo(() => emps.filter((e) => teamId === "all" || e.team === teamId), [emps, teamId]);
  const openTeamInfo = teams.find((t) => t.id === teamId);
  const openLead = openTeamInfo ? emps.find((e) => e.id === openTeamInfo.lead) : null;

  const { list, totals } = useMemo(() => {
    const base = scoped.filter((e) =>
      (dept === "all" || e.dept === dept) &&
      (org === "all" || e.org === org) &&
      (empId === "all" || e.id === empId) &&
      `${e.name} ${e.teamName} ${e.org || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
    const all = base.map((e) => calcTotals(from, to, e, infoOf));
    const keep = all.map((t) =>
      status === "all" || (status === "pending" && t.pending > 0) || (status === "missing" && t.missing > 0) || (status === "leave" && t.leave > 0));
    return { list: base.filter((_, i) => keep[i]), totals: all.filter((_, i) => keep[i]) };
  }, [scoped, dept, org, empId, query, status, from, to, infoOf]);
  const agg = useMemo(() => sumTotals(totals), [totals]);

  const move = (n) =>
    setAnchor(view === "week" ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1));
  const pick = (id) => { setEmpId(String(id)); setDept("all"); setStatus("all"); };
  const sendApprove = (items) => run(async () => { if (items.length) put(await api.approve(items)); });
  const approve = (group) => {
    if (!hasPermission("timesheets.approve.bulk")) return;
    sendApprove(group.flatMap((e) => daysBetween(from, to)
      .filter((day) => { const i = infoOf(day, e); return i.type === "work" && i.status === "Pending"; })
      .map((day) => ({ employee: e.id, date: keyOf(day) }))));
  };

  const openTeam = (id) => { setTeamId(id); setEmpId("all"); setDept("all"); setStatus("all"); setQuery(""); };
  const openDay = useCallback((eid, day) => { if (hasPermission("timesheets.details")) setDetail({ empId: eid, day }); }, [hasPermission]);
  const closeDay = useCallback(() => setDetail(null), []);
  const approveDay = (e, day) => { if (hasPermission("timesheets.approve")) sendApprove([{ employee: e.id, date: keyOf(day) }]); };
  const saveEdit = async (e, day, form) => hasPermission("timesheets.update") &&
    run(async () => put([await api.saveEntry({ ...form, employee: e.id, date: keyOf(day) })]));
  const resetEdit = (e, day) => {
    if (!hasPermission("timesheets.reset")) return;
    run(async () => {
      const res = await api.reset({ employee: e.id, date: keyOf(day) });
      if (res.removed) setEntries((prev) => { const n = { ...prev }; delete n[`${e.id}:${keyOf(day)}`]; return n; });
      else put([res.entry]);
    });
  };
  const detailEmp = detail ? emps.find((e) => e.id === detail.empId) : null;
  const reviewEmp = reviewId != null ? emps.find((e) => e.id === reviewId) : null;
  const reviewDays = useMemo(
    () => (reviewEmp ? daysBetween(from, to).filter((d) => { const i = infoOf(d, reviewEmp); return i.type === "work" && i.status === "Pending"; }) : []),
    [reviewEmp, from, to, infoOf]
  );
  const approveAllOf = (e) => approve([e]);
  // close the popup automatically once nothing is left to approve
  useEffect(() => { if (reviewId != null && reviewDays.length === 0) setReviewId(null); }, [reviewId, reviewDays]);
  const isAdmin = data.isAdmin;
  const active = hasPermission("timesheets.view") && tab === "timesheet" ? "timesheet" : "scheduler";
  const canUpdateTimesheets = hasPermission("timesheets.update");
  const canCreateTimesheets = hasPermission("timesheets.create");
  const canApproveTimesheets = hasPermission("timesheets.approve");
  const me = emps.find((e) => e.id === data.me) || { id: data.me, name: "Admin", team: "", country: "IN", holidays: {} };

  const saveTeam = ({ id, ...body }) => {
    if (id ? !hasPermission("scheduler.teams.update") : !hasPermission("scheduler.teams.create")) return;
    run(async () => { await api.saveTeam(id, body); await reload(); setTeamModal(null); });
  };
  const deleteTeam = (id) => {
    if (!hasPermission("scheduler.teams.delete")) return;
    run(async () => { await api.deleteTeam(id); await reload(); if (teamId === id) setTeamId("all"); setTeamModal(null); });
  };
  const openTeamModal = (team) => { if (team ? hasPermission("scheduler.teams.update") : hasPermission("scheduler.teams.create")) setTeamModal({ team }); };
  const actions = {
    savePlan: (id, body) => run(async () => { if (id) await api.updatePlan(id, body); else await api.createPlan(body); setPlans(await api.plans()); }),
    deletePlan: (id) => run(async () => { await api.deletePlan(id); setPlans(await api.plans()); }),
    ackPlan: (id) => run(async () => { await api.ackPlan(id); setPlans(await api.plans()); }),
    saveManager: (id, body) => run(async () => { await api.saveManager(id, body); await reload(); }),
    deleteManager: (id) => run(async () => { await api.deleteManager(id); await reload(); }),
  };
  const teamModalEl = teamModal && (
    <TeamModal team={teamModal.team} people={emps} teams={teams} onSave={saveTeam} onDelete={deleteTeam} onClose={() => setTeamModal(null)} canCreate={hasPermission("scheduler.teams.create")} canUpdate={hasPermission("scheduler.teams.update")} canDelete={hasPermission("scheduler.teams.delete")} />
  );

  const label = view === "month"
    ? `${MONTHS[from.getMonth()]} ${from.getFullYear()}`
    : `${from.getDate()} ${MONTHS[from.getMonth()].slice(0, 3)} – ${to.getDate()} ${MONTHS[to.getMonth()].slice(0, 3)} ${to.getFullYear()}`;

  const viewTabs = (
    <div className="ts-tabs" role="tablist">
      {["week", "month"].map((v) => (
        <button key={v} role="tab" aria-selected={view === v} className="ts-tab" onClick={() => setView(v)}>
          {v === "week" ? "Weekly" : "Monthly"}
        </button>
      ))}
    </div>
  );
  const navBox = (
    <div className="ts-nav">
      <button className="ts-btn" onClick={() => move(-1)} aria-label="Previous">‹</button>
      <span className="ts-lbl">{label}</span>
      <button className="ts-btn" onClick={() => move(1)} aria-label="Next">›</button>
      <button className="ts-btn ts-btn--pri" onClick={() => setAnchor(TODAY)}>Today</button>
    </div>
  );

  if (loadError) return <div className="ts-wrap"><div className="ts-empty">Could not load data: {loadError}</div></div>;
  if (!ready) return <div className="ts-wrap"><div className="ts-empty">Loading…</div></div>;

  if (showMine) {
    return (
      <div className="ts-wrap">
        <EmployeeTimesheet onAddTimesheet={onAddTimesheet} onBack={() => setShowMine(false)} />
      </div>
    );
  }

  if (active === "scheduler") {
    return (
      <div className="ts-wrap">
        <Scheduler role={isAdmin ? "superadmin" : "employee"} me={me} people={emps} teams={teams} plans={plans} managers={data.managers} actions={actions} onTeam={openTeamModal} onMine={() => setShowMine(true)} />
        {teamModalEl}
      </div>
    );
  }

  /* ===== Page 2: one team (or everyone) ===== */
  const title = openTeamInfo ? openTeamInfo.name : "Timesheets";
  return (
    <div className="ts-wrap">
      <header className="ts-head">
        <h1>{title}</h1>
        <p>
          {openTeamInfo
            ? `${openLead ? `Led by ${openLead.name} · ` : ""}${scoped.length} ${scoped.length === 1 ? "person" : "people"}. Hours, leave and overtime are filled automatically from each person's shift.`
            : "Hours, leave and overtime for everyone, filled automatically from each person's shift."}
        </p>
        <div className="ts-shifts">
          {Object.values(config.shifts).filter((r) => r.name !== NO_SHIFT.name).map((r) => (
            <span className="ts-chip" key={r.name}>
              <b>{r.name}</b> {timeRange(r)}, {r.desc}
            </span>
          ))}
        </div>
      </header>

      <section className="ts-kpis" aria-label="Summary for the selected period">
        <Kpi icon="👥" tone="blue" label={labels.employees} value={list.length} sub={`${agg.workDays || 0} working days logged`} />
        <Kpi icon="⏱" tone="green" label="Total hours" value={fmt(agg.total || 0)} sub={SHOW.ot ? `Overtime ${fmt(agg.ot || 0)}` : ""} />
        <Kpi icon="⏳" tone="amber" label="Pending approval" value={agg.pending || 0} sub="days waiting">
          {(agg.pending || 0) > 0 && hasPermission("timesheets.approve.bulk") && <button className="ts-approve" onClick={() => approve(list)}>Approve all</button>}
        </Kpi>
        <Kpi icon="⚠" tone="rose" label="Missing timesheets" value={agg.missing || 0} sub="days not filled" />
        <Kpi icon="🌴" tone="violet" label="Leave days" value={SHOW.leave ? agg.leave || 0 : "—"} sub={`${agg.off || 0} week-off days`} />
        <Kpi icon="✓" tone="teal" label="Attendance" value={`${attendanceOf(agg)}%`} sub={SHOW.leave ? `${agg.holiday || 0} holiday days` : ""} />
      </section>

      <main className="ts-panel">
        <div className="ts-top">
        <div className="ts-filters">
          {hasTeams && (
            <select value={teamId} onChange={(e) => openTeam(e.target.value)} aria-label="Team">
              <option value="all">All {labels.teams.toLowerCase()}</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          <select value={org} onChange={(e) => { const next = e.target.value; setOrg(next); const selectedOrg = organizations.find((item) => item.name === next); if (selectedOrg) setActiveOrganization(selectedOrg); }} aria-label="Organization">
            <option value="all">All organizations</option>
            {[...new Set(scoped.map((e) => e.org).filter(Boolean))].map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
            <option value="all">All {labels.departments.toLowerCase()}</option>
            {[...new Set(scoped.map((e) => e.dept))].map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={empId} onChange={(e) => setEmpId(e.target.value)} aria-label="Employee">
            <option value="all">All {labels.employees.toLowerCase()}</option>
            {scoped.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            {STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or team" aria-label="Search by employee name or team" />
          {isAdmin && openTeamInfo && hasPermission("scheduler.teams.update") && <button type="button" className="ts-btn" onClick={() => openTeamModal(openTeamInfo)}>✎ Edit team</button>}
        </div>

        <div className="ts-bar">
          <div className="ts-bar-l">
            {emps.some((e) => e.id === data.me) && <button type="button" className="ts-btn ts-mine" onClick={() => setShowMine(true)}>👤 My Timesheet</button>}
            {viewTabs}
            {view === "month" && (
              <div className="ts-tabs ts-tabs--sm" role="tablist" aria-label="Monthly layout">
                {[["grid", "Team grid"], ["calendar", "Calendars"]].map(([v, l]) => (
                  <button key={v} role="tab" aria-selected={layout === v} className="ts-tab" onClick={() => setLayout(v)}>{l}</button>
                ))}
              </div>
            )}
            {empId !== "all" && (
              <button className="ts-btn" onClick={() => setEmpId("all")}>{teamId === "all" ? "Show everyone" : "Show whole team"}</button>
            )}
          </div>
          {navBox}
        </div>
        </div>

        {list.length === 0 ? (
          <div className="ts-empty">No employees match these filters. Clear a filter or search to see everyone.</div>
        ) : view === "week" ? (
          <WeekView list={list} totals={totals} from={from} to={to} infoOf={infoOf} onPick={pick} onReview={setReviewId} onOpen={openDay} canApprove={canApproveTimesheets} />
        ) : layout === "grid" ? (
          <TeamGrid list={list} totals={totals} from={from} to={to} infoOf={infoOf} onPick={pick} onOpen={openDay} showTeam={teamId === "all" && hasTeams} />
        ) : (
          <MonthCalendars list={list} totals={totals} from={from} to={to} infoOf={infoOf} onPick={pick} onOpen={openDay} />
        )}

        <div className="ts-legend">
          <span><i style={{ background: "var(--ts-ok)" }} />Approved</span>
          <span><i style={{ background: "var(--ts-pen)" }} />Pending approval</span>
          <span><i style={{ background: "var(--ts-ot)" }} />Overtime</span>
          <span><i style={{ background: "var(--ts-lv)" }} />Leave / missing</span>
          <span><i style={{ background: "var(--ts-hol)" }} />Holiday</span>
          <span><i className="ts-hatch" />Week off</span>
          <span><i className="ts-dash" />Scheduled</span>
        </div>

        <div className="ts-sum">
          {[["Working days", agg.workDays || 0], ["Regular hours", fmt(agg.regular || 0)], ["Overtime", !SHOW.ot ? "Hidden" : fmt(agg.ot || 0)],
            ["Week-off days", agg.off || 0], ["Holidays", SHOW.leave ? agg.holiday || 0 : "—"], ["Leave days", SHOW.leave ? agg.leave || 0 : "—"]]
            .map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}
        </div>
      </main>

      {reviewEmp && reviewDays.length > 0 && !detail && (
        <ReviewDays
          emp={reviewEmp}
          days={reviewDays}
          infoOf={infoOf}
          onApprove={approveDay}
          onApproveAll={approveAllOf}
          onSave={saveEdit}
          onClose={() => setReviewId(null)}
          canUpdate={canUpdateTimesheets}
          canApprove={canApproveTimesheets}
        />
      )}
      {detail && detailEmp && (
        <DayDetail
          key={`${detail.empId}:${keyOf(detail.day)}`}
          emp={detailEmp}
          day={detail.day}
          info={infoOf(detail.day, detailEmp)}
          locked={addDays(mondayOf(detail.day), 6) < LOCK_BEFORE}
          onClose={closeDay}
          onApprove={approveDay}
          onSave={saveEdit}
          onReset={resetEdit}
          canUpdate={canUpdateTimesheets}
          canCreate={canCreateTimesheets}
          canApprove={canApproveTimesheets}
        />
      )}
      {teamModalEl}
    </div>
  );
}