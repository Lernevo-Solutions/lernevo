import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePermissionSystem } from "./permissionSystem";
import "./Scheduler.css";

/* =====================================================================
   Scheduler
   - Super admin: gives plans to a person or a whole team, edits / deletes them,
     creates / edits teams.
   - Employee: sees only their own upcoming plans and can acknowledge them.
   Props come from <Timesheet/> so both tabs share the same teams, people and plans.
   ===================================================================== */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const NOW = new Date();
const TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
const parseKey = (k) => { const [y, m, dd] = k.split("-").map(Number); return new Date(y, m - 1, dd); };
const addDays = (dt, n) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
const mondayOf = (dt) => addDays(dt, -((dt.getDay() + 6) % 7));
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const clock = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? `:${pad(m)}` : ""} ${h < 12 ? "AM" : "PM"}`; };
const timeSpan = (p) => `${clock(p.start)} – ${clock(p.end)}`;
const hueOf = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const diffDays = (k) => Math.round((parseKey(k) - TODAY) / 864e5);
const relDay = (k) => {
  const n = diffDays(k);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return FULL_DAYS[parseKey(k).getDay()];
};
const niceDate = (k) => { const x = parseKey(k); return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)} ${x.getFullYear()}`; };

export const PLAN_TYPES = {
  project: { label: "Project work", icon: "💼" },
  meeting: { label: "Meeting", icon: "🤝" },
  training: { label: "Training", icon: "🎓" },
  visit: { label: "Client visit", icon: "📍" },
  shift: { label: "Shift change", icon: "🔄" },
  other: { label: "Other", icon: "✨" },
  holiday: { label: "Holiday", icon: "🎉" },
};

/* =====================================================================
   Shifts (24 hours): every plan belongs to the shift its START time falls in.
   Change from / to (24h clock) to match your company shifts. Night wraps past midnight.
   ===================================================================== */
export const SHIFTS = [
  { id: "morning", label: "Morning", icon: "🌅", from: 6, to: 14 },
  { id: "afternoon", label: "Afternoon", icon: "🌇", from: 14, to: 22 },
  { id: "night", label: "Night", icon: "🌙", from: 22, to: 6 },
];
const shiftOfHour = (h) => (SHIFTS.find((s) => (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to)) || SHIFTS[0]).id;
const shiftOf = (p) => shiftOfHour(Math.floor(toMin(p.start) / 60));
const shiftRange = (s) => `${clock(`${pad(s.from)}:00`)} – ${clock(`${pad(s.to)}:00`)}`;
const hr24 = (t) => { const [h, m] = t.split(":").map(Number); return `${pad(h % 12 || 12)}:${pad(m)}${h < 12 ? "AM" : "PM"}`; };
const dayRange = (items) => {
  const st = items.reduce((a, p) => (toMin(p.start) < toMin(a) ? p.start : a), items[0].start);
  const en = items.reduce((a, p) => (toMin(p.end) > toMin(a) ? p.end : a), items[0].end);
  return `${hr24(st)}–${hr24(en)}`;
};
const shiftGroups = (items) => SHIFTS.map((s) => ({ ...s, list: items.filter((p) => shiftOf(p) === s.id) })).filter((g) => g.list.length);

/* =====================================================================
   Country holidays
   - Each employee can have a `country` ("IN", "US", "GB", "AE", "SG" ... or "India", "UK", "UAE"). Default is "IN".
   - Public holidays are shown on the board / month / popups for the people of that country, so the super admin
     sees them while planning. SAMPLE 2026 dates below: replace with your own calendar (or pass a `holidays`
     prop with the same shape: { IN: [["2026-11-08", "Diwali"], ...], US: [...] }).
   ===================================================================== */
export const COUNTRIES = {
  IN: { name: "India", alias: ["india"] },
  US: { name: "USA", alias: ["usa", "united states", "us"] },
  GB: { name: "UK", alias: ["uk", "united kingdom", "england", "gb"] },
  AE: { name: "UAE", alias: ["uae", "united arab emirates", "ae"] },
  SG: { name: "Singapore", alias: ["singapore", "sg"] },
  AU: { name: "Australia", alias: ["australia", "au"] },
  CA: { name: "Canada", alias: ["canada", "ca"] },
  DE: { name: "Germany", alias: ["germany", "de"] },
  FR: { name: "France", alias: ["france", "fr"] },
  JP: { name: "Japan", alias: ["japan", "jp"] },
  ZA: { name: "South Africa", alias: ["south africa", "za"] },
  NZ: { name: "New Zealand", alias: ["new zealand", "nz"] },
};

export const HOLIDAYS = {
  IN: [
    ["2026-01-01", "New Year's Day"], ["2026-01-26", "Republic Day"], ["2026-03-04", "Holi"], ["2026-04-03", "Good Friday"],
    ["2026-04-14", "Tamil New Year"], ["2026-05-01", "May Day"], ["2026-08-15", "Independence Day"], ["2026-09-14", "Ganesh Chaturthi"],
    ["2026-10-02", "Gandhi Jayanti"], ["2026-10-20", "Dussehra"], ["2026-11-08", "Diwali"], ["2026-12-25", "Christmas"],
  ],
  US: [
    ["2026-01-01", "New Year's Day"], ["2026-01-19", "MLK Day"], ["2026-02-16", "Presidents' Day"], ["2026-05-25", "Memorial Day"],
    ["2026-06-19", "Juneteenth"], ["2026-07-03", "Independence Day (observed)"], ["2026-09-07", "Labor Day"], ["2026-10-12", "Columbus Day"],
    ["2026-11-11", "Veterans Day"], ["2026-11-26", "Thanksgiving"], ["2026-12-25", "Christmas"],
  ],
  GB: [
    ["2026-01-01", "New Year's Day"], ["2026-04-03", "Good Friday"], ["2026-04-06", "Easter Monday"], ["2026-05-04", "Early May bank holiday"],
    ["2026-05-25", "Spring bank holiday"], ["2026-08-31", "Summer bank holiday"], ["2026-12-25", "Christmas"], ["2026-12-28", "Boxing Day (substitute)"],
  ],
  AE: [["2026-01-01", "New Year's Day"], ["2026-12-02", "National Day"], ["2026-12-03", "National Day"]],
  SG: [
    ["2026-01-01", "New Year's Day"], ["2026-02-17", "Chinese New Year"], ["2026-02-18", "Chinese New Year"], ["2026-04-03", "Good Friday"],
    ["2026-05-01", "Labour Day"], ["2026-08-10", "National Day (observed)"], ["2026-11-09", "Deepavali (observed)"], ["2026-12-25", "Christmas"],
  ],
  AU: [
    ["2026-01-01", "New Year's Day"], ["2026-01-26", "Australia Day"], ["2026-04-03", "Good Friday"], ["2026-04-06", "Easter Monday"],
    ["2026-04-25", "Anzac Day"], ["2026-12-25", "Christmas"], ["2026-12-26", "Boxing Day"],
  ],
  CA: [
    ["2026-01-01", "New Year's Day"], ["2026-04-03", "Good Friday"], ["2026-05-18", "Victoria Day"], ["2026-07-01", "Canada Day"],
    ["2026-09-07", "Labour Day"], ["2026-09-30", "Truth and Reconciliation Day"], ["2026-10-12", "Thanksgiving"], ["2026-12-25", "Christmas"], ["2026-12-26", "Boxing Day"],
  ],
  DE: [
    ["2026-01-01", "New Year's Day"], ["2026-04-03", "Good Friday"], ["2026-04-06", "Easter Monday"], ["2026-05-01", "Labour Day"],
    ["2026-05-14", "Ascension Day"], ["2026-05-25", "Whit Monday"], ["2026-10-03", "German Unity Day"], ["2026-12-25", "Christmas"], ["2026-12-26", "Second Christmas Day"],
  ],
  FR: [
    ["2026-01-01", "New Year's Day"], ["2026-04-06", "Easter Monday"], ["2026-05-01", "Labour Day"], ["2026-05-08", "Victory Day"],
    ["2026-05-14", "Ascension Day"], ["2026-05-25", "Whit Monday"], ["2026-07-14", "Bastille Day"], ["2026-08-15", "Assumption"],
    ["2026-11-01", "All Saints' Day"], ["2026-11-11", "Armistice Day"], ["2026-12-25", "Christmas"],
  ],
  JP: [
    ["2026-01-01", "New Year's Day"], ["2026-02-11", "National Foundation Day"], ["2026-02-23", "Emperor's Birthday"], ["2026-04-29", "Showa Day"],
    ["2026-05-03", "Constitution Day"], ["2026-05-04", "Greenery Day"], ["2026-05-05", "Children's Day"], ["2026-08-11", "Mountain Day"],
    ["2026-11-03", "Culture Day"], ["2026-11-23", "Labour Thanksgiving Day"],
  ],
  ZA: [
    ["2026-01-01", "New Year's Day"], ["2026-03-21", "Human Rights Day"], ["2026-04-03", "Good Friday"], ["2026-04-06", "Family Day"],
    ["2026-04-27", "Freedom Day"], ["2026-05-01", "Workers' Day"], ["2026-06-16", "Youth Day"], ["2026-08-10", "Women's Day (observed)"],
    ["2026-09-24", "Heritage Day"], ["2026-12-16", "Day of Reconciliation"], ["2026-12-25", "Christmas"], ["2026-12-26", "Day of Goodwill"],
  ],
  NZ: [
    ["2026-01-01", "New Year's Day"], ["2026-01-02", "Day after New Year's Day"], ["2026-02-06", "Waitangi Day"], ["2026-04-03", "Good Friday"],
    ["2026-04-06", "Easter Monday"], ["2026-06-01", "King's Birthday"], ["2026-07-10", "Matariki"], ["2026-10-26", "Labour Day"],
    ["2026-12-25", "Christmas"], ["2026-12-26", "Boxing Day"],
  ],
};

const countryOf = (e) => {
  const raw = String((e && e.country) || "IN").trim();
  const up = raw.toUpperCase();
  if (COUNTRIES[up]) return up;
  const low = raw.toLowerCase();
  return Object.keys(COUNTRIES).find((k) => COUNTRIES[k].alias.includes(low)) || up;
};
const countryLabel = (code) => (COUNTRIES[code] ? COUNTRIES[code].name : code);
const buildHolidayMap = (h) => {
  const m = {};
  Object.entries(h || {}).forEach(([code, list]) => { m[code] = {}; list.forEach(([d, n]) => { m[code][d] = n; }); });
  return m;
};
// holiday for this person on this date (key "YYYY-MM-DD") -> { name, country } | null
const holidayInfo = (hm, e, k) => {
  const c = countryOf(e);
  const name = hm[c] && hm[c][k];
  return name ? { name, country: countryLabel(c) } : null;
};

/** Demo plans, relative to today (past 10 days to next 16 days). Replace with your API data (same shape).
 *  Every working day is a FULL 9:00 AM – 6:00 PM plan (no fixed lunch: employees take their break as they need). Each team has 2 day layouts. */
const DAY_PLANS = {
  Operations: [
    [
      ["meeting", "Daily stand-up", "09:00", "09:30", "Quick round of today's targets."],
      ["project", "Shift handover report", "09:30", "11:00", "Update the handover sheet before you leave."],
      ["training", "Safety drill", "11:00", "13:00", "Mandatory for everyone on the floor."],
      ["project", "Inventory audit", "14:00", "16:30", "Count zone B and C, report mismatches."],
      ["meeting", "End-of-day review", "16:30", "18:00", "Share progress and blockers."],
    ],
    [
      ["meeting", "Daily stand-up", "09:00", "09:30", "Quick round of today's targets."],
      ["visit", "Vendor warehouse visit", "09:30", "13:00", "Carry your ID card. Cab is arranged."],
      ["project", "Dispatch & stock planning", "14:00", "16:30", "Plan tomorrow's dispatch list."],
      ["project", "Handover sheet update", "16:30", "18:00", "Close out today's open items."],
    ],
  ],
  Sales: [
    [
      ["meeting", "Sales huddle", "09:00", "09:30", "Targets and priorities for the day."],
      ["project", "Proposal drafting", "09:30", "13:00", "Share the draft with your manager by evening."],
      ["visit", "Client demo", "14:00", "16:00", "Demo deck is in the shared folder."],
      ["meeting", "Pipeline review", "16:00", "17:00", "Update your deals before the call."],
      ["project", "CRM update", "17:00", "18:00", "Log today's calls and next steps."],
    ],
    [
      ["meeting", "Sales huddle", "09:00", "09:30", "Targets and priorities for the day."],
      ["training", "Product knowledge session", "09:30", "13:00", "Certificate is issued at the end."],
      ["visit", "Customer follow-up visit", "14:00", "17:00", "Carry brochures and the price list."],
      ["project", "Update deals & notes", "17:00", "18:00", ""],
    ],
  ],
  Support: [
    [
      ["meeting", "Escalation review", "09:00", "10:00", "Bring your open tickets."],
      ["project", "Knowledge-base update", "10:00", "13:00", "Rewrite the top 10 outdated articles."],
      ["training", "New helpdesk tool training", "14:00", "16:00", "Login details will be mailed."],
      ["other", "Ticket backlog clean-up", "16:00", "18:00", ""],
    ],
    [
      ["meeting", "Escalation review", "09:00", "09:45", "Bring your open tickets."],
      ["other", "Ticket handling", "09:45", "13:00", "Clear the oldest tickets first."],
      ["project", "Knowledge-base articles", "14:00", "16:30", ""],
      ["meeting", "Team sync", "16:30", "17:00", "Hand over pending tickets."],
      ["other", "Ticket backlog clean-up", "17:00", "18:00", ""],
    ],
  ],
  Finance: [
    [
      ["meeting", "Finance huddle", "09:00", "09:30", "Priorities for the day."],
      ["project", "Month-end closing", "09:30", "13:00", "Reconcile all open ledgers."],
      ["project", "Invoice approvals", "14:00", "15:30", ""],
      ["meeting", "Budget review", "15:30", "17:00", "Bring the variance report."],
      ["project", "Variance report", "17:00", "18:00", "Send the final copy to your manager."],
    ],
    [
      ["other", "Vendor payments run", "09:00", "12:00", "Needs two-person sign-off."],
      ["project", "Invoice approvals", "12:00", "13:00", ""],
      ["training", "GST filing update", "14:00", "16:00", "Mandatory for the finance team."],
      ["project", "Ledger reconciliation", "16:00", "18:00", ""],
    ],
  ],
  Admin: [
    [
      ["meeting", "Office planning", "09:00", "10:00", ""],
      ["project", "Asset register update", "10:00", "13:00", "Tag all new laptops."],
      ["visit", "Facility inspection", "14:00", "16:00", ""],
      ["other", "Visitor pass audit", "16:00", "18:00", ""],
    ],
    [
      ["meeting", "Office planning", "09:00", "09:30", ""],
      ["training", "First-aid refresher", "09:30", "13:00", "Mandatory."],
      ["project", "Vendor & supplies follow-up", "14:00", "16:30", ""],
      ["other", "Visitor pass audit", "16:30", "18:00", ""],
    ],
  ],
};
const GENERIC = DAY_PLANS.Operations;
const rnd = (i, off, k) => Math.abs(Math.sin(i * 12.9898 + off * 78.233 + k * 37.719) * 43758.5453) % 1;

const WEEKEND = [
  ["shift", "Weekend on-call", "09:00", "17:00", "Keep your phone on. Comp-off is added."],
  ["other", "Overtime cover", "10:00", "16:00", "Approved overtime."],
  ["training", "Weekend workshop", "10:00", "13:00", "Optional but recommended."],
  ["visit", "Client event support", "11:00", "15:00", "Dress code: formals."],
];

// Every person gets a full 9 AM – 6 PM plan on every working day (past 10 days to next 16 days).
// Weekends keep a single optional plan.
export function seedPlans(employees) {
  const out = [];
  let n = 1;
  employees.forEach((e, i) => {
    const layouts = DAY_PLANS[e.dept] || GENERIC;
    for (let off = -10; off <= 16; off++) {
      const day = addDays(TODAY, off);
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      const picks = weekend
        ? [WEEKEND[Math.floor(rnd(i, off, 2) * WEEKEND.length)]]
        : layouts[Math.floor(rnd(i, off, 2) * layouts.length)];
      picks.forEach((s, j) => out.push({
        id: `p${n++}`, empId: e.id, date: keyOf(day), type: s[0], title: s[1], start: s[2], end: s[3], note: s[4],
        ack: off < 0 ? true : off <= 1 ? (i + off + j) % 2 === 0 : rnd(i, off, 5 + j) < 0.2,
      }));
    }
  });
  return out;
}

function useEscape(fn) {
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") fn(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [fn]);
}

const Avatar = ({ emp }) => (
  <span className="ts-av sc-av" style={{ "--h": (emp.id * 67) % 360 }}>{emp.name.slice(0, 2).toUpperCase()}</span>
);

/* ---------------------------------------------------------------------
   Pager: shows PAGE_SIZE rows at a time, Next / Prev for the rest
   --------------------------------------------------------------------- */
const PAGE_SIZE = 6;

function Pager({ page, total, size = PAGE_SIZE, label, onPage, compact }) {
  const pages = Math.ceil(total / size);
  if (pages <= 1) return null;
  const from = page * size + 1;
  const to = Math.min(total, (page + 1) * size);
  // 1 … 4 5 6 … 20   (first, last and the pages around the current one)
  const nums = [];
  for (let i = 0; i < pages; i++) {
    if (i === 0 || i === pages - 1 || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return (
    <div className={`sc-pager ${compact ? "sc-pager--sm" : ""}`}>
      <span className="sc-pg-info">Showing <b>{from}–{to}</b> of {total} {label}</span>
      <div className="sc-pg-btns">
        <button type="button" className="sc-pg" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous">‹{!compact && " Prev"}</button>
        {!compact && nums.map((n, i) => n === "…"
          ? <span key={`d${i}`} className="sc-pg-dots">…</span>
          : <button type="button" key={n} className={`sc-pg sc-pg--n ${n === page ? "is-on" : ""}`} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>{n + 1}</button>)}
        <button type="button" className="sc-pg" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next">{!compact && "Next "}›</button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Plan popup (super admin): create for a person / whole team, or edit
   --------------------------------------------------------------------- */
function PlanModal({ plan, prefill, people, teams, onSave, onDelete, onClose, canCreate, canUpdate, canDelete }) {
  const { hasPermission } = usePermissionSystem();
  const editing = Boolean(plan);
  const [target, setTarget] = useState(
    editing ? `e:${plan.empId}` : prefill && prefill.empId ? `e:${prefill.empId}` : people[0] ? `e:${people[0].id}` : ""
  );
  const [date, setDate] = useState((plan && plan.date) || (prefill && prefill.date) || keyOf(TODAY));
  const [start, setStart] = useState((plan && plan.start) || "09:00");
  const [end, setEnd] = useState((plan && plan.end) || "10:00");
  const [type, setType] = useState((plan && plan.type) || "project");
  const [title, setTitle] = useState((plan && plan.title) || "");
  const [note, setNote] = useState((plan && plan.note) || "");
  const [err, setErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(onClose);

  const submit = (ev) => {
    ev.preventDefault();
    if (editing ? !canUpdate : !canCreate) return;
    if (!target) return setErr("Choose who this plan is for.");
    if (!title.trim()) return setErr("Give the plan a title.");
    if (!date) return setErr("Pick a date.");
    if (toMin(end) <= toMin(start)) return setErr("End time must be after the start time.");
    onSave({ date, start, end, type, title: title.trim(), note: note.trim() }, target, plan);
  };

  const teamsWithPeople = teams.filter((t) => people.some((e) => e.team === t.id));

  return (
    <div className="sc-ov" onClick={onClose}>
      <form className="sc-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-modal="true" aria-label={editing ? "Edit plan" : "New plan"}>
        <button type="button" className="sc-x" onClick={onClose} aria-label="Close">×</button>
        <h3>{editing ? "Edit plan" : "Give a new plan"}</h3>
        <p className="sc-sub">{editing ? "Changes are sent to the employee and they will need to acknowledge again." : "Assign work to one person or to a whole team."}</p>

        <label className="sc-f">
          <span>Assign to</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)} disabled={editing}>
            {teamsWithPeople.length > 0 && !editing && hasPermission("scheduler.schedule.assign_team") && (
              <optgroup label="Whole team">
                {teamsWithPeople.map((t) => (
                  <option key={t.id} value={`t:${t.id}`}>👥 {t.name} ({people.filter((e) => e.team === t.id).length} people)</option>
                ))}
              </optgroup>
            )}
            <optgroup label="Individual">
              {people.map((e) => <option key={e.id} value={`e:${e.id}`}>{e.name} · {e.role}</option>)}
            </optgroup>
          </select>
        </label>

        <div className="sc-f">
          <span>Type</span>
          <div className="sc-types">
            {Object.entries(PLAN_TYPES).map(([k, v]) => (
              <button type="button" key={k} className={`sc-typebtn sc-t-${k}`} aria-pressed={type === k} onClick={() => setType(k)}>
                <span aria-hidden="true">{v.icon}</span> {v.label}
              </button>
            ))}
          </div>
        </div>

        <label className="sc-f">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Client demo preparation" maxLength={80} autoFocus />
        </label>

        <div className="sc-row3">
          <label className="sc-f"><span>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="sc-f"><span>From</span><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="sc-f"><span>To</span><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>

        <label className="sc-f">
          <span>Note for the employee <em>(optional)</em></span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Anything they should know or bring" maxLength={300} />
        </label>

        {err && <p className="sc-err" role="alert">{err}</p>}

        <div className="sc-actions">
          {editing && canDelete && !confirmDel && <button type="button" className="sc-btn sc-btn--danger" onClick={() => setConfirmDel(true)}>Delete</button>}
          {editing && canDelete && confirmDel && (
            <>
              <button type="button" className="sc-btn sc-btn--danger sc-btn--solid" onClick={() => onDelete(plan)}>Yes, delete</button>
              <button type="button" className="sc-btn" onClick={() => setConfirmDel(false)}>Keep</button>
            </>
          )}
          <span className="sc-spacer" />
          <button type="button" className="sc-btn" onClick={onClose}>Cancel</button>
          {(editing ? canUpdate : canCreate) && <button type="submit" className="sc-btn sc-btn--pri">{editing ? "Save changes" : "Give plan"}</button>}
        </div>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Day popup (super admin): everything planned for one person on one day
   --------------------------------------------------------------------- */
function DayModal({ emp, date, items, onEdit, onAdd, onClose, canEdit, canCreate }) {
  const { hasPermission } = usePermissionSystem();
  useEscape(onClose);
  const mins = items.reduce((a, p) => a + toMin(p.end) - toMin(p.start), 0);
  const hrs = `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`;
  return (
    <div className="sc-ov" onClick={onClose}>
      <div className="sc-modal sc-modal--day" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${emp.name} plans on ${niceDate(date)}`}>
        <button type="button" className="sc-x" onClick={onClose} aria-label="Close">×</button>
        <div className="sc-dm-head">
          <Avatar emp={emp} />
          <div><b>{emp.name}</b><small>{emp.role} · {emp.dept}{emp.org ? ` · ${emp.org}` : ""}</small></div>
        </div>
        <div className="sc-dm-date">
          <b>{relDay(date)}</b> · {FULL_DAYS[parseKey(date).getDay()]}, {niceDate(date)}
          <span>{items.length} {items.length === 1 ? "plan" : "plans"} · {hrs}</span>
        </div>

        <ul className="sc-dm-list">
          {items.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={!canEdit} className={`sc-dm-item sc-t-${p.type}`} onClick={() => onEdit(p)}>
                <span className="sc-time"><b>{clock(p.start)}</b><small>{clock(p.end)}</small></span>
                <span className="sc-body">
                  <b>{PLAN_TYPES[p.type].icon} {p.title}</b>
                  <small>{PLAN_TYPES[p.type].label}{p.note && hasPermission("scheduler.view.notes") ? ` · ${p.note}` : ""}</small>
                </span>
                <span className={`sc-ack ${p.ack ? "is-ok" : ""}`}>{p.ack ? "✓ Got it" : "Waiting"}</span>
                <span className="sc-pen" aria-hidden="true">✎</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="sc-actions">
          <span className="sc-spacer" />
          <button type="button" className="sc-btn" onClick={onClose}>Close</button>
          {canCreate && <button type="button" className="sc-btn sc-btn--pri" onClick={onAdd}>＋ Add plan</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Team popup (super admin): create or edit a team and pick its people
   --------------------------------------------------------------------- */
export function TeamModal({ team, people, teams, onSave, onDelete, onClose, canCreate = true, canUpdate = true, canDelete = true }) {
  const { hasPermission } = usePermissionSystem();
  const editing = Boolean(team);
  const [name, setName] = useState((team && team.name) || "");
  const [lead, setLead] = useState(team && team.lead != null ? String(team.lead) : "");
  const [members, setMembers] = useState(() => new Set(team ? people.filter((e) => e.team === team.id).map((e) => e.id) : []));
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(onClose);

  // brand-new members created right inside this popup
  const [added, setAdded] = useState([]);
  const [adding, setAdding] = useState(false);
  const [nf, setNf] = useState({ name: "", role: "Associate", dept: "", country: "IN" });
  const [addErr, setAddErr] = useState("");
  const nextId = useRef(Math.max(0, ...people.map((e) => Number(e.id) || 0)));
  const everyone = useMemo(() => [...added, ...people], [added, people]); // new ones on top
  const depts = useMemo(() => [...new Set(people.map((e) => e.dept).filter(Boolean))], [people]);

  const addMember = () => {
    const nm = nf.name.trim();
    if (!nm) return setAddErr("Enter the member's name.");
    if (everyone.some((e) => e.name.toLowerCase() === nm.toLowerCase())) return setAddErr("Someone with this name already exists.");
    nextId.current += 1;
    const p = { id: nextId.current, name: nm, role: nf.role.trim() || "Associate", dept: nf.dept.trim() || "General", country: nf.country, team: null, isNew: true };
    setAdded((a) => [p, ...a]);
    setMembers((prev) => new Set(prev).add(p.id)); // auto-select
    setNf({ name: "", role: nf.role, dept: nf.dept, country: nf.country }); // keep role/dept/country for quick next entry
    setAddErr("");
    setErr("");
    setQ("");
  };
  const removeNew = (id) => {
    setAdded((a) => a.filter((p) => p.id !== id));
    setMembers((prev) => { const n = new Set(prev); n.delete(id); return n; });
    if (String(id) === lead) setLead("");
  };

  const toggle = (id) => setMembers((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const teamName = (id) => (teams.find((t) => t.id === id) || {}).name;

  const submit = (ev) => {
    ev.preventDefault();
    if (editing ? !canUpdate : !canCreate) return;
    const nm = name.trim();
    if (!nm) return setErr("Give the team a name.");
    if (teams.some((t) => t.name.toLowerCase() === nm.toLowerCase() && (!team || t.id !== team.id))) return setErr("A team with this name already exists.");
    if (members.size === 0 && !lead) return setErr("Add at least one person to the team.");
    const all = new Set(members);
    if (lead) all.add(Number(lead));
    const leadId = lead ? Number(lead) : [...all][0];
    // newPeople = members created in this popup (already have unique numeric ids); the parent must add them to its people list
    const newPeople = added.filter((p) => all.has(p.id)).map(({ isNew, ...p }) => p);
    onSave({ id: team && team.id, name: nm, lead: leadId, members: [...all], newPeople });
  };

  const shown = everyone.filter((e) => `${e.name} ${e.role} ${e.dept}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="sc-ov" onClick={onClose}>
      <form className="sc-modal sc-modal--wide" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-modal="true" aria-label={editing ? "Edit team" : "Create team"}>
        <button type="button" className="sc-x" onClick={onClose} aria-label="Close">×</button>
        <h3>{editing ? "Edit team" : "Create a new team"}</h3>
        <p className="sc-sub">A person belongs to one team. Picking someone from another team moves them here.</p>

        <div className="sc-row2">
          <label className="sc-f"><span>Team name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Marketing Team" maxLength={40} autoFocus /></label>
          <label className="sc-f">
            <span>Team lead</span>
            <select value={lead} onChange={(e) => setLead(e.target.value)}>
              <option value="">Select a lead</option>
              {everyone.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.role}{e.isNew ? " (new)" : ""}</option>)}
            </select>
          </label>
        </div>

        <div className="sc-f">
          <span className="sc-mhead">
            <span>Members <b className="sc-count">{new Set([...members, ...(lead ? [Number(lead)] : [])]).size} selected</b></span>
            {(editing ? canUpdate : canCreate) && <button type="button" className="sc-btn sc-btn--sm sc-addm" onClick={() => { setAdding((v) => !v); setAddErr(""); }} aria-expanded={adding}>{adding ? "× Close" : "＋ New member"}</button>}
          </span>

          {adding && (
            <div className="sc-newm">
              <div className="sc-newm-grid">
                <label><small>Name *</small><input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addMember(); } }} placeholder="e.g. Karthik" maxLength={40} autoFocus /></label>
                <label><small>Role</small><input value={nf.role} onChange={(e) => setNf({ ...nf, role: e.target.value })} placeholder="Associate" maxLength={30} /></label>
                <label><small>Department</small><input list="sc-depts" value={nf.dept} onChange={(e) => setNf({ ...nf, dept: e.target.value })} placeholder="e.g. Sales" maxLength={30} /></label>
                <label><small>Country</small>
                  <select value={nf.country} onChange={(e) => setNf({ ...nf, country: e.target.value })}>
                    {Object.entries(COUNTRIES).map(([code, c]) => <option key={code} value={code}>{c.name}</option>)}
                  </select>
                </label>
              </div>
              <datalist id="sc-depts">{depts.map((d) => <option key={d} value={d} />)}</datalist>
              {addErr && <p className="sc-err" role="alert">{addErr}</p>}
              <button type="button" className="sc-btn sc-btn--pri sc-btn--sm" onClick={addMember}>Add to team</button>
            </div>
          )}

          <input className="sc-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" />
          <ul className="sc-people">
            {shown.map((e) => {
              const on = members.has(e.id) || String(e.id) === lead;
              const from = e.team && (!team || e.team !== team.id) ? teamName(e.team) : "";
              return (
                <li key={e.id}>
                  <label className={on ? "is-on" : ""}>
                    <input type="checkbox" checked={on} disabled={String(e.id) === lead || (Boolean(team) && !hasPermission("scheduler.teams.members"))} onChange={() => toggle(e.id)} />
                    <Avatar emp={e} />
                    <span className="sc-pn"><b>{e.name}</b><small>{e.role} · {e.dept}{e.org ? ` · ${e.org}` : ""}</small></span>
                    {e.isNew && <em className="sc-new">New</em>}
                    {String(e.id) === lead && <em className="sc-lead">Lead</em>}
                    {from && on && String(e.id) !== lead && <em className="sc-moves">moves from {from}</em>}
                    {from && !on && <em className="sc-in">in {from}</em>}
                  </label>
                  {e.isNew && <button type="button" className="sc-rm" onClick={() => removeNew(e.id)} aria-label={`Remove ${e.name}`} title="Remove new member">×</button>}
                </li>
              );
            })}
            {shown.length === 0 && <li className="sc-none">No one matches “{q}”.</li>}
          </ul>
        </div>

        {err && <p className="sc-err" role="alert">{err}</p>}

        <div className="sc-actions">
          {editing && canDelete && !confirmDel && <button type="button" className="sc-btn sc-btn--danger" onClick={() => setConfirmDel(true)}>Delete team</button>}
          {editing && canDelete && confirmDel && (
            <>
              <button type="button" className="sc-btn sc-btn--danger sc-btn--solid" onClick={() => onDelete(team.id)}>Yes, delete</button>
              <button type="button" className="sc-btn" onClick={() => setConfirmDel(false)}>Keep</button>
            </>
          )}
          <span className="sc-spacer" />
          <button type="button" className="sc-btn" onClick={onClose}>Cancel</button>
          {(editing ? canUpdate : canCreate) && <button type="submit" className="sc-btn sc-btn--pri">{editing ? "Save team" : "Create team"}</button>}
        </div>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Managers: Manager -> Team leads (one per team) -> Team members.
   A manager owns one or more teams; each team already has its lead.
   Pass `managers` + `setManagers` from the parent to keep them (and save to your API);
   otherwise they live inside this component with the demo data below.
   --------------------------------------------------------------------- */
const seedManagers = (teams) => {
  if (!teams.length) return [];
  const half = Math.ceil(teams.length / 2);
  const a = { id: "m1", name: "Rajesh Kumar", teamIds: teams.slice(0, half).map((t) => t.id) };
  const b = { id: "m2", name: "Priya Nair", teamIds: teams.slice(half).map((t) => t.id) };
  return b.teamIds.length ? [a, b] : [a];
};

export function ManagerModal({ manager, teams, people, managers, onSave, onDelete, onClose, canCreate = true, canUpdate = true, canDelete = true }) {
  const { hasPermission } = usePermissionSystem();
  const editing = Boolean(manager);
  const [name, setName] = useState((manager && manager.name) || "");
  const [picked, setPicked] = useState(() => new Set((manager && manager.teamIds) || []));
  const [err, setErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(onClose);

  const toggle = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ownerOf = (tid) => managers.find((g) => g.teamIds.includes(tid) && (!manager || g.id !== manager.id));
  const leadOf = (t) => people.find((e) => e.id === t.lead);

  const submit = (ev) => {
    ev.preventDefault();
    if (editing ? !canUpdate : !canCreate) return;
    const nm = name.trim();
    if (!nm) return setErr("Give the manager a name.");
    if (managers.some((g) => g.name.toLowerCase() === nm.toLowerCase() && (!manager || g.id !== manager.id))) return setErr("A manager with this name already exists.");
    onSave({ id: manager && manager.id, name: nm, teamIds: [...picked] });
  };

  return (
    <div className="sc-ov" onClick={onClose}>
      <form className="sc-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-modal="true" aria-label={editing ? "Edit manager" : "Create manager"}>
        <button type="button" className="sc-x" onClick={onClose} aria-label="Close">×</button>
        <h3>{editing ? "Edit manager" : "Create a new manager"}</h3>
        <p className="sc-sub">Pick the teams this manager looks after. Each team has one manager, so picking a team from another manager moves it here.</p>

        <label className="sc-f">
          <span>Manager name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rajesh Kumar" maxLength={40} autoFocus />
        </label>

        <div className="sc-f">
          <span className="sc-mhead"><span>Teams <b className="sc-count">{picked.size} selected</b></span></span>
          <ul className="sc-people">
            {teams.map((t) => {
              const on = picked.has(t.id);
              const lead = leadOf(t);
              const from = ownerOf(t.id);
              return (
                <li key={t.id}>
                  <label className={on ? "is-on" : ""}>
                    <input type="checkbox" checked={on} disabled={!hasPermission("scheduler.managers.assign")} onChange={() => toggle(t.id)} />
                    <span className="sc-tic" style={{ "--h": hueOf(t.id) }}>{t.name.slice(0, 2).toUpperCase()}</span>
                    <span className="sc-pn"><b>{t.name}</b><small>{lead ? `Lead ${lead.name}` : "No lead"} · {people.filter((e) => e.team === t.id).length} people</small></span>
                    {from && on && <em className="sc-moves">moves from {from.name}</em>}
                    {from && !on && <em className="sc-in">under {from.name}</em>}
                  </label>
                </li>
              );
            })}
            {teams.length === 0 && <li className="sc-none">No teams yet. Create a team first.</li>}
          </ul>
        </div>

        {err && <p className="sc-err" role="alert">{err}</p>}

        <div className="sc-actions">
          {editing && canDelete && !confirmDel && <button type="button" className="sc-btn sc-btn--danger" onClick={() => setConfirmDel(true)}>Delete manager</button>}
          {editing && canDelete && confirmDel && (
            <>
              <button type="button" className="sc-btn sc-btn--danger sc-btn--solid" onClick={() => onDelete(manager.id)}>Yes, delete</button>
              <button type="button" className="sc-btn" onClick={() => setConfirmDel(false)}>Keep</button>
            </>
          )}
          <span className="sc-spacer" />
          <button type="button" className="sc-btn" onClick={onClose}>Cancel</button>
          {(editing ? canUpdate : canCreate) && <button type="submit" className="sc-btn sc-btn--pri">{editing ? "Save manager" : "Create manager"}</button>}
        </div>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------------
   Super admin view
   --------------------------------------------------------------------- */
function AdminScheduler({ people, teams, plans, setPlans, onTeam, holidays, managers, setManagers, canCreatePlan, canUpdatePlan, canDeletePlan, canCreateTeam, canUpdateTeam, canDeleteTeam, canCreateManager, canUpdateManager, canDeleteManager }) {
  const [teamFilter, setTeamFilter] = useState("all");
  const [q, setQ] = useState("");
  const [view, setView] = useState("board");
  const [anchor, setAnchor] = useState(TODAY);
  const [modal, setModal] = useState(null); // { plan } | { prefill } | {}
  const [page, setPage] = useState(0);      // board: people page
  const [monthAnchor, setMonthAnchor] = useState(new Date(TODAY.getFullYear(), TODAY.getMonth(), 1));
  const [mgrFilter, setMgrFilter] = useState("all"); // "all" | manager id | "none"
  const [localMgrs, setLocalMgrs] = useState(() => seedManagers(teams));
  const mgrs = managers || localMgrs;
  const setMgrs = setManagers || setLocalMgrs;
  useEffect(() => { setPage(0); }, [teamFilter, mgrFilter, q, view]);
  const [mgrOpen, setMgrOpen] = useState(false);   // manager dropdown
  const [teamOpen, setTeamOpen] = useState(false); // team dropdown
  const mgrRef = useRef(null);
  const teamRef = useRef(null);
  useEffect(() => {
    if (!mgrOpen && !teamOpen) return undefined;
    const onDown = (e) => {
      if (mgrRef.current && !mgrRef.current.contains(e.target)) setMgrOpen(false);
      if (teamRef.current && !teamRef.current.contains(e.target)) setTeamOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") { setMgrOpen(false); setTeamOpen(false); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [mgrOpen, teamOpen]);

  const hm = useMemo(() => buildHolidayMap(holidays), [holidays]);
  const todayKey = keyOf(TODAY);
  const weekStart = mondayOf(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekLabel = `${days[0].getDate()} ${MONTHS[days[0].getMonth()].slice(0, 3)} – ${days[6].getDate()} ${MONTHS[days[6].getMonth()].slice(0, 3)} ${days[6].getFullYear()}`;

  const mgrOfTeam = useMemo(() => {
    const m = {};
    mgrs.forEach((g) => g.teamIds.forEach((t) => { m[t] = g.id; }));
    return m;
  }, [mgrs]);
  const visTeams = useMemo(
    () => teams.filter((t) => mgrFilter === "all" || (mgrFilter === "none" ? !mgrOfTeam[t.id] : mgrOfTeam[t.id] === mgrFilter)),
    [teams, mgrFilter, mgrOfTeam]
  );
  const visTeamIds = useMemo(() => new Set(visTeams.map((t) => t.id)), [visTeams]);
  const scopePeople = useMemo(() => (mgrFilter === "all" ? people : people.filter((e) => visTeamIds.has(e.team))), [people, mgrFilter, visTeamIds]);
  const inTeam = useMemo(() => scopePeople.filter((e) => teamFilter === "all" || e.team === teamFilter), [scopePeople, teamFilter]);
  const pickMgr = (id) => { setMgrFilter(id); setTeamFilter("all"); };
  const activeMgr = mgrs.find((g) => g.id === mgrFilter);
  const activeTeam = teams.find((t) => t.id === teamFilter);
  const hasUnassigned = teams.some((t) => !mgrOfTeam[t.id]);
  const saveManager = ({ id, name, teamIds }) => {
    if (id ? !canUpdateManager : !canCreateManager) return;
    setMgrs((prev) => {
      const cleaned = prev.map((g) => ({ ...g, teamIds: g.teamIds.filter((t) => !teamIds.includes(t)) }));
      if (id) return cleaned.map((g) => (g.id === id ? { ...g, name, teamIds } : g));
      return [...cleaned, { id: `m${Date.now().toString(36)}`, name, teamIds }];
    });
    setModal(null);
  };
  const deleteManager = (id) => { if (!canDeleteManager) return; setMgrs((prev) => prev.filter((g) => g.id !== id)); if (mgrFilter === id) pickMgr("all"); setModal(null); };
  const scoped = useMemo(() => inTeam.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase())), [inTeam, q]);
  const scopedIds = useMemo(() => new Set(scoped.map((e) => e.id)), [scoped]);
  const empById = useMemo(() => Object.fromEntries(people.map((e) => [e.id, e])), [people]);

  const byCell = useMemo(() => {
    const m = {};
    plans.forEach((p) => {
      const k = `${p.empId}:${p.date}`;
      if (!m[k]) m[k] = [];
      m[k].push(p);
    });
    Object.values(m).forEach((a) => a.sort((x, y) => toMin(x.start) - toMin(y.start)));
    return m;
  }, [plans]);

  const dayCount = (k) => plans.filter((p) => p.date === k && scopedIds.has(p.empId)).length;

  const monthLabel = `${MONTHS[monthAnchor.getMonth()]} ${monthAnchor.getFullYear()}`;
  const monthLast = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() + 1, 0);
  const monthDays = Array.from({ length: monthLast.getDate() }, (_, i) => new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), i + 1));
  const shiftMonth = (n) => setMonthAnchor(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth() + n, 1));

  // KPIs follow the team filter
  const teamIds = new Set(inTeam.map((e) => e.id));
  const upcoming = plans.filter((p) => teamIds.has(p.empId) && p.date >= todayKey);
  const wkFrom = keyOf(mondayOf(TODAY));
  const wkTo = keyOf(addDays(mondayOf(TODAY), 6));
  const thisWeek = upcoming.filter((p) => p.date >= wkFrom && p.date <= wkTo).length;
  const planned = new Set(upcoming.map((p) => p.empId)).size;
  const waiting = upcoming.filter((p) => !p.ack).length;

  // holidays of ALL countries on a date -> hover popover on the day header
  const holsOn = (k) => Object.keys(hm).filter((c) => hm[c][k]).map((c) => ({
    code: c, name: hm[c][k], country: countryLabel(c), count: people.filter((e) => countryOf(e) === c).length,
  }));
  const holPop = (k, list) => (
    <div className="sc-hpop" role="tooltip">
      <b className="sc-hpop-t">🎉 Holidays · {niceDate(k)}</b>
      {list.map((x) => (
        <div key={x.code} className="sc-hpop-r">
          <span className="sc-hpop-c">{x.code}</span>
          <span className="sc-hpop-n"><b>{x.name}</b><small>{x.country}{x.count ? ` · ${x.count} ${x.count === 1 ? "person" : "people"}` : ""}</small></span>
        </div>
      ))}
    </div>
  );

  const planCell = (e, day) => {
    const k = keyOf(day);
    const items = byCell[`${e.id}:${k}`] || [];
    const cls = `sc-bcell ${k === todayKey ? "is-today" : ""} ${k < todayKey ? "is-past" : ""} ${day.getDay() % 6 === 0 ? "is-wknd" : ""}`;
    const range = items.length ? dayRange(items) : "";
    const hol = holidayInfo(hm, e, k);
    const tip = [
      hol ? `🎉 ${hol.name} (${hol.country} holiday)` : "",
      items.length ? items.map((p) => `${clock(p.start)} – ${clock(p.end)}  ${p.title}`).join("\n") : "Add a plan",
    ].filter(Boolean).join("\n");
    return (
      <button
        type="button" key={k} className={cls} disabled={!items.length && !canCreatePlan}
        onClick={() => setModal(items.length ? { day: { empId: e.id, date: k } } : { prefill: { empId: e.id, date: k } })}
        title={tip}
        aria-label={`${e.name}, ${niceDate(k)}: ${items.length ? `${range}. Click to view` : "no plans. Click to add"}`}
      >
        {items.length ? (
          <>
            {items.every((p) => p.type === "holiday")
              ? <span className="sc-trange sc-trange--hol">🎉<em>{items[0].title || "Holiday"}</em></span>
              : <span className="sc-trange">{range}</span>}
            {items.every((p) => p.ack) && <i className="sc-tick" title="All acknowledged">✓</i>}
          </>
        ) : <span className="sc-addhint">＋</span>}
      </button>
    );
  };

  const savePlan = (data, target, existing) => {
    if (existing ? !canUpdatePlan : !canCreatePlan) return;
    if (existing) {
      setPlans((prev) => prev.map((x) => (x.id === existing.id ? { ...x, ...data, ack: false } : x)));
    } else {
      const ids = target.startsWith("t:") ? people.filter((e) => e.team === target.slice(2)).map((e) => e.id) : [Number(target.slice(2))];
      const stamp = Date.now().toString(36);
      setPlans((prev) => [...prev, ...ids.map((id) => ({ id: `p${stamp}-${id}`, empId: id, ack: false, ...data }))]);
    }
    setModal(null);
  };
  const deletePlan = (p) => { if (!canDeletePlan) return; setPlans((prev) => prev.filter((x) => x.id !== p.id)); setModal(null); };

  const boardPages = Math.max(1, Math.ceil(scoped.length / PAGE_SIZE));
  const pg = Math.min(page, boardPages - 1);
  const pageRows = scoped;

  const kpis = [
    ["📅", "blue", "Upcoming plans", upcoming.length, "from today onwards"],
    ["🗓", "violet", "This week", thisWeek, "plans on the calendar"],
    ["👥", "teal", "People planned", `${planned}/${inTeam.length}`, "have something upcoming"],
    ["⏳", "amber", "Awaiting “Got it”", waiting, "not acknowledged yet"],
  ];

  return (
    <div className="sc">
      <header className="sc-hero">
        <div>
          <h1>Scheduler</h1>
          <p>Plan the work for every team, give it to a person or a whole team, and edit it any time.</p>
        </div>
        <div className="sc-hero-btns">
          {canCreatePlan && <button type="button" className="sc-hbtn sc-hbtn--solid" onClick={() => setModal({})}>＋ New plan</button>}
          {canCreateTeam && <button type="button" className="sc-hbtn" onClick={() => onTeam(null)}>👥 New team</button>}
          {canCreateManager && <button type="button" className="sc-hbtn" onClick={() => setModal({ mgr: {} })}>👔 New manager</button>}
        </div>
      </header>

      <section className="sc-kpis" aria-label="Scheduler summary">
        {kpis.map(([ic, tone, label, val, sub]) => (
          <div key={label} className={`sc-kpi sc-kpi--${tone}`}>
            <span className="sc-kic" aria-hidden="true">{ic}</span>
            <div><small>{label}</small><b>{val}</b><em>{sub}</em></div>
          </div>
        ))}
      </section>

      <nav className="sc-tbar" aria-label="Manager and teams">
        <div className="sc-mdd" ref={mgrRef}>
          <span className="sc-bar-lbl">Manager</span>
          <div className="sc-mdd-wrap">
            <button type="button" className={`sc-mdd-btn ${mgrOpen ? "is-open" : ""}`} aria-haspopup="listbox" aria-expanded={mgrOpen} onClick={() => setMgrOpen((v) => !v)}>
              {activeMgr
                ? <span className="sc-tic" style={{ "--h": hueOf(activeMgr.id) }}>{activeMgr.name.slice(0, 2).toUpperCase()}</span>
                : <span className={`sc-tic ${mgrFilter === "all" ? "sc-tic--all" : ""}`}>{mgrFilter === "all" ? "★" : "?"}</span>}
              <span className="sc-tt">
                <b>{activeMgr ? activeMgr.name : mgrFilter === "none" ? "No manager" : "All managers"}</b>
                <small>{activeMgr
                  ? `${visTeams.length} ${visTeams.length === 1 ? "team" : "teams"} · ${scopePeople.length} ${scopePeople.length === 1 ? "person" : "people"}`
                  : `${mgrs.length} ${mgrs.length === 1 ? "manager" : "managers"} · ${teams.length} ${teams.length === 1 ? "team" : "teams"}`}</small>
              </span>
              <i className="sc-caret" aria-hidden="true">▾</i>
            </button>
            {mgrOpen && (
              <div className="sc-mdd-menu" role="listbox" aria-label="Choose a manager">
                <div className={`sc-mdd-row ${mgrFilter === "all" ? "is-on" : ""}`}>
                  <button type="button" role="option" aria-selected={mgrFilter === "all"} className="sc-mdd-main" onClick={() => { pickMgr("all"); setMgrOpen(false); }}>
                    <span className="sc-tic sc-tic--all">★</span>
                    <span className="sc-tt"><b>All managers</b><small>{teams.length} {teams.length === 1 ? "team" : "teams"} · {people.length} people</small></span>
                  </button>
                </div>
                {mgrs.map((g) => {
                  const gt = teams.filter((t) => g.teamIds.includes(t.id));
                  const cnt = people.filter((p) => gt.some((t) => t.id === p.team)).length;
                  return (
                    <div key={g.id} className={`sc-mdd-row ${mgrFilter === g.id ? "is-on" : ""}`}>
                      <button type="button" role="option" aria-selected={mgrFilter === g.id} className="sc-mdd-main" onClick={() => { pickMgr(g.id); setMgrOpen(false); }}>
                        <span className="sc-tic" style={{ "--h": hueOf(g.id) }}>{g.name.slice(0, 2).toUpperCase()}</span>
                        <span className="sc-tt"><b className="sc-mdd-teams">{gt.length ? gt.map((t) => t.name).join(", ") : "No teams yet"}</b><small>{g.name} · {cnt} {cnt === 1 ? "person" : "people"}</small></span>
                      </button>
                      {canUpdateManager && <button type="button" className="sc-edit" onClick={() => { setMgrOpen(false); setModal({ mgr: { manager: g } }); }} aria-label={`Edit ${g.name}`} title="Edit manager">✎</button>}
                    </div>
                  );
                })}
                {hasUnassigned && mgrs.length > 0 && (
                  <div className={`sc-mdd-row ${mgrFilter === "none" ? "is-on" : ""}`}>
                    <button type="button" role="option" aria-selected={mgrFilter === "none"} className="sc-mdd-main" onClick={() => { pickMgr("none"); setMgrOpen(false); }}>
                      <span className="sc-tic">?</span>
                      <span className="sc-tt"><b>No manager</b><small>{teams.filter((t) => !mgrOfTeam[t.id]).length} teams to assign</small></span>
                    </button>
                  </div>
                )}
                {canCreateManager && <button type="button" className="sc-mdd-new" onClick={() => { setMgrOpen(false); setModal({ mgr: {} }); }}>＋ New manager</button>}
              </div>
            )}
          </div>
        </div>

        <span className="sc-bar-sep" aria-hidden="true" />
        <div className="sc-mdd" ref={teamRef}>
          <span className="sc-bar-lbl">Team</span>
          <div className="sc-mdd-wrap">
            <button type="button" className={`sc-mdd-btn ${teamOpen ? "is-open" : ""}`} aria-haspopup="listbox" aria-expanded={teamOpen} onClick={() => setTeamOpen((v) => !v)}>
              {activeTeam
                ? <span className="sc-tic" style={{ "--h": hueOf(activeTeam.id) }}>{activeTeam.name.slice(0, 2).toUpperCase()}</span>
                : <span className="sc-tic sc-tic--all">★</span>}
              <span className="sc-tt">
                <b>{activeTeam ? activeTeam.name : "All teams"}</b>
                <small>{activeTeam
                  ? `${people.filter((p) => p.team === activeTeam.id).length} people${empById[activeTeam.lead] ? ` · Lead ${empById[activeTeam.lead].name}` : ""}`
                  : `${visTeams.length} ${visTeams.length === 1 ? "team" : "teams"} · ${scopePeople.length} ${scopePeople.length === 1 ? "person" : "people"}`}</small>
              </span>
              <i className="sc-caret" aria-hidden="true">▾</i>
            </button>
            {teamOpen && (
              <div className="sc-mdd-menu" role="listbox" aria-label="Choose a team">
                <div className={`sc-mdd-row ${teamFilter === "all" ? "is-on" : ""}`}>
                  <button type="button" role="option" aria-selected={teamFilter === "all"} className="sc-mdd-main" onClick={() => { setTeamFilter("all"); setTeamOpen(false); }}>
                    <span className="sc-tic sc-tic--all">★</span>
                    <span className="sc-tt"><b>All teams</b><small>{scopePeople.length} {scopePeople.length === 1 ? "person" : "people"} in {visTeams.length} {visTeams.length === 1 ? "team" : "teams"}</small></span>
                  </button>
                </div>
                {visTeams.map((t) => {
                  const mem = people.filter((p) => p.team === t.id);
                  const lead = empById[t.lead];
                  return (
                    <div key={t.id} className={`sc-mdd-row ${teamFilter === t.id ? "is-on" : ""}`}>
                      <button type="button" role="option" aria-selected={teamFilter === t.id} className="sc-mdd-main" onClick={() => { setTeamFilter(t.id); setTeamOpen(false); }}>
                        <span className="sc-tic" style={{ "--h": hueOf(t.id) }}>{t.name.slice(0, 2).toUpperCase()}</span>
                        <span className="sc-tt"><b>{t.name}</b><small>{mem.length} {mem.length === 1 ? "person" : "people"}{lead ? ` · Lead ${lead.name}` : ""}</small></span>
                      </button>
                      {canUpdateTeam && <button type="button" className="sc-edit" onClick={() => { setTeamOpen(false); onTeam(t); }} aria-label={`Edit ${t.name}`} title="Edit team">✎</button>}
                    </div>
                  );
                })}
                {visTeams.length === 0 && <p className="sc-hint">{teams.length === 0 ? "No teams yet." : "This manager has no teams yet."}</p>}
                {canCreateTeam && <button type="button" className="sc-mdd-new" onClick={() => { setTeamOpen(false); onTeam(null); }}>＋ New team</button>}
              </div>
            )}
          </div>
        </div>
        {teams.length === 0 && <span className="sc-hint">No teams yet. Create your first team to start planning.</span>}
      </nav>

      <div className="sc-layout">

        <main className="sc-main">
          <div className="sc-toolbar">
            <div className="sc-seg" role="tablist" aria-label="Scheduler view">
              {[["board", "Week board"], ["month", "Month"]].map(([v, l]) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>{l}</button>
              ))}
            </div>
            <input className="sc-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" />
            {view === "month" && (
              <div className="sc-wnav">
                <button type="button" className="sc-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
                <span>{monthLabel}</span>
                <button type="button" className="sc-btn" onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
                <button type="button" className="sc-btn sc-btn--pri" onClick={() => setMonthAnchor(new Date(TODAY.getFullYear(), TODAY.getMonth(), 1))}>Today</button>
              </div>
            )}
            {view === "board" && (
              <div className="sc-wnav">
                <button type="button" className="sc-btn" onClick={() => setAnchor(addDays(anchor, -7))} aria-label="Previous week">‹</button>
                <span>{weekLabel}</span>
                <button type="button" className="sc-btn" onClick={() => setAnchor(addDays(anchor, 7))} aria-label="Next week">›</button>
                <button type="button" className="sc-btn sc-btn--pri" onClick={() => setAnchor(TODAY)}>Today</button>
              </div>
            )}
          </div>

          {scoped.length === 0 ? (
            <div className="sc-empty">No one to show here. Pick another team or clear the search.</div>
          ) : view === "board" ? (
            <div className="sc-scroll">
              <div className="sc-board">
                <div className="sc-brow sc-brow--head">
                  <div className="sc-bwho sc-corner">{scoped.length} {scoped.length === 1 ? "person" : "people"}</div>
                  {days.map((day) => {
                    const hl = holsOn(keyOf(day));
                    return (
                    <div key={keyOf(day)} className={`sc-bday ${keyOf(day) === todayKey ? "is-today" : ""} ${hl.length ? "has-hol" : ""}`} tabIndex={hl.length ? 0 : undefined}>
                      <small>{DAYS[day.getDay()]}</small><b>{day.getDate()}</b>
                      <span className="sc-load">{dayCount(keyOf(day))} {dayCount(keyOf(day)) === 1 ? "plan" : "plans"}</span>
                      {hl.length > 0 && holPop(keyOf(day), hl)}
                    </div>
                    );
                  })}
                </div>
                {pageRows.map((e) => (
                  <div className="sc-brow" key={e.id}>
                    <div className="sc-bwho">
                      <Avatar emp={e} />
                      <span><b>{e.name}</b><small>{e.role}{e.org ? ` · ${e.org}` : ""}</small></span>
                    </div>
                    {days.map((day) => planCell(e, day))}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="sc-scroll">
              <div className="sc-board sc-board--month" style={{ "--n": monthDays.length }}>
                <div className="sc-brow sc-brow--head">
                  <div className="sc-bwho sc-corner">{scoped.length} {scoped.length === 1 ? "person" : "people"}</div>
                  {monthDays.map((day) => {
                    const k = keyOf(day);
                    const hl = holsOn(k);
                    return (
                      <div key={k} className={`sc-bday ${k === todayKey ? "is-today" : ""} ${day.getDay() % 6 === 0 ? "is-wknd" : ""} ${hl.length ? "has-hol" : ""}`} tabIndex={hl.length ? 0 : undefined}>
                        <small>{DAYS[day.getDay()]}</small><b>{day.getDate()}</b>
                        <span className="sc-load">{dayCount(k)}</span>
                        {hl.length > 0 && holPop(k, hl)}
                      </div>
                    );
                  })}
                </div>
                {pageRows.map((e) => (
                  <div className="sc-brow" key={e.id}>
                    <div className="sc-bwho">
                      <Avatar emp={e} />
                      <span><b>{e.name}</b><small>{e.role}{e.org ? ` · ${e.org}` : ""}</small></span>
                    </div>
                    {monthDays.map((day) => planCell(e, day))}
                  </div>
                ))}
              </div>
            </div>
          )}
          
        </main>
      </div>

      {modal && modal.day && empById[modal.day.empId] && (
        <DayModal
          emp={empById[modal.day.empId]} date={modal.day.date}
          items={byCell[`${modal.day.empId}:${modal.day.date}`] || []}
          canEdit={canUpdatePlan || canDeletePlan}
          canCreate={canCreatePlan}
          onEdit={(p) => setModal({ plan: p })}
          onAdd={() => setModal({ prefill: { empId: modal.day.empId, date: modal.day.date } })}
          onClose={() => setModal(null)}
        />
      )}
      {modal && modal.mgr && (
        <ManagerModal manager={modal.mgr.manager} teams={teams} people={people} managers={mgrs} onSave={saveManager} onDelete={deleteManager} onClose={() => setModal(null)} canCreate={canCreateManager} canUpdate={canUpdateManager} canDelete={canDeleteManager} />
      )}
      {modal && !modal.day && !modal.mgr && (
        <PlanModal plan={modal.plan} prefill={modal.prefill} people={people} teams={teams} onSave={savePlan} onDelete={deletePlan} onClose={() => setModal(null)} canCreate={canCreatePlan} canUpdate={canUpdatePlan} canDelete={canDeletePlan} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------
   Employee view: only my upcoming plans
   --------------------------------------------------------------------- */
function startsIn(p) {
  const n = diffDays(p.date);
  if (n === 0) {
    const t = new Date();
    const nowM = t.getHours() * 60 + t.getMinutes();
    if (nowM >= toMin(p.end)) return "Completed";
    if (nowM >= toMin(p.start)) return "In progress now";
    const m = toMin(p.start) - nowM;
    return `Starts in ${m >= 60 ? `${Math.floor(m / 60)}h ` : ""}${m % 60}m`;
  }
  return n === 1 ? "Tomorrow" : `In ${n} days`;
}

function EmployeeScheduler({ me, people, teams, plans, setPlans, onMine, holidays }) {
  const [sel, setSel] = useState(null);
  const todayKey = keyOf(TODAY);
  const team = teams.find((t) => t.id === me.team);
  const lead = team ? people.find((e) => e.id === team.lead) : null;

  const mine = useMemo(
    () => plans.filter((p) => p.empId === me.id && p.date >= todayKey)
      .sort((a, b) => (a.date === b.date ? toMin(a.start) - toMin(b.start) : a.date < b.date ? -1 : 1)),
    [plans, me.id, todayKey]
  );
  const open = mine.filter((p) => startsIn(p) !== "Completed");
  const next = open[0];
  const strip = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i));
  const countOn = (k) => mine.filter((p) => p.date === k).length;
  const shown = sel ? mine.filter((p) => p.date === sel) : mine;
  const groups = [];
  shown.forEach((p) => {
    const g = groups[groups.length - 1];
    if (g && g.date === p.date) g.items.push(p); else groups.push({ date: p.date, items: [p] });
  });
  const ack = (id) => setPlans((prev) => prev.map((x) => (x.id === id ? { ...x, ack: true } : x)));
  const waiting = mine.filter((p) => !p.ack).length;

  return (
    <div className="sc">
      <header className="sc-hero sc-hero--me">
        <div>
          <span className="sc-eyebrow">{team ? team.name : "Your schedule"}</span>
          <h1>Hi {me.name} 👋</h1>
          <p>{open.length ? `You have ${open.length} upcoming ${open.length === 1 ? "plan" : "plans"}${waiting ? `, ${waiting} waiting for your “Got it”` : ", all acknowledged"}.` : "Nothing planned yet. Your admin will add plans here."}</p>
        </div>
        <div className="sc-hero-btns">
          <button type="button" className="sc-hbtn sc-hbtn--solid" onClick={onMine}>👤 My Timesheet</button>
        </div>
        {lead && lead.id !== me.id && <div className="sc-lead-card"><Avatar emp={lead} /><span><small>Team lead</small><b>{lead.name}</b></span></div>}
      </header>

      {next && (
        <section className={`sc-next sc-t-${next.type}`} aria-label="Next up">
          <div className="sc-next-l">
            <span className="sc-pill">{startsIn(next)}</span>
            <h2>{PLAN_TYPES[next.type].icon} {next.title}</h2>
            <p className="sc-next-when">{relDay(next.date)}, {niceDate(next.date)} · {timeSpan(next)}</p>
            {next.note && <p className="sc-next-note">{next.note}</p>}
          </div>
          <div className="sc-next-r">
            <span className="sc-next-type">{PLAN_TYPES[next.type].label}</span>
            {next.ack
              ? <span className="sc-gotit">✓ You acknowledged this</span>
              : <button type="button" className="sc-hbtn sc-hbtn--solid" onClick={() => ack(next.id)}>Got it ✓</button>}
          </div>
        </section>
      )}

      <section className="sc-strip" aria-label="Next 7 days">
        {strip.map((day) => {
          const k = keyOf(day);
          const c = countOn(k);
          return (
            <button type="button" key={k} className={`sc-sday ${sel === k ? "is-on" : ""} ${k === todayKey ? "is-today" : ""}`} onClick={() => setSel(sel === k ? null : k)} aria-pressed={sel === k}>
              <small>{k === todayKey ? "Today" : DAYS[day.getDay()]}</small>
              <b>{day.getDate()}</b>
              <span className="sc-dots" aria-label={`${c} plans`}>
                {c === 0 ? <i className="sc-dot sc-dot--none" /> : Array.from({ length: Math.min(c, 3) }, (_, i) => <i key={i} className="sc-dot" />)}
              </span>
            </button>
          );
        })}
      </section>

      <section className="sc-agenda sc-agenda--me">
        <div className="sc-ah">
          <h2>{sel ? `${relDay(sel)} · ${niceDate(sel)}` : "All upcoming plans"}</h2>
          {sel && <button type="button" className="sc-mini" onClick={() => setSel(null)}>Show all</button>}
        </div>
        {groups.length === 0 && <div className="sc-empty">{sel ? "Nothing planned for this day." : "No upcoming plans."}</div>}
        {groups.map((g) => (
          <div key={g.date} className="sc-day">
            <h3><b>{relDay(g.date)}</b><span>{niceDate(g.date)}</span><em>{g.items.length}</em></h3>
            {g.items.map((p) => (
              <div key={p.id} className={`sc-item sc-item--me sc-t-${p.type}`}>
                <span className="sc-time"><b>{clock(p.start)}</b><small>{clock(p.end)}</small></span>
                <span className="sc-body">
                  <b>{PLAN_TYPES[p.type].icon} {p.title}</b>
                  <small>{PLAN_TYPES[p.type].label}{p.note ? ` · ${p.note}` : ""}</small>
                </span>
                {p.ack ? <span className="sc-ack is-ok">✓ Got it</span> : <button type="button" className="sc-btn sc-btn--pri sc-btn--sm" onClick={() => ack(p.id)}>Got it</button>}
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

export default function Scheduler({ role = "superadmin", me, people, teams, plans, setPlans, onTeam, onMine, holidays = HOLIDAYS, managers, setManagers }) {
  const { hasPermission } = usePermissionSystem();
  const permissions = {
    canCreatePlan: hasPermission("scheduler.schedule.create"), canUpdatePlan: hasPermission("scheduler.schedule.update"), canDeletePlan: hasPermission("scheduler.schedule.delete"),
    canCreateTeam: hasPermission("scheduler.teams.create"), canUpdateTeam: hasPermission("scheduler.teams.update"), canDeleteTeam: hasPermission("scheduler.teams.delete"),
    canCreateManager: hasPermission("scheduler.managers.create"), canUpdateManager: hasPermission("scheduler.managers.update"), canDeleteManager: hasPermission("scheduler.managers.delete"),
  };
  return role === "superadmin" || hasPermission("scheduler.view")
    ? <AdminScheduler people={people} teams={teams} plans={plans} setPlans={setPlans} onTeam={onTeam} holidays={holidays} managers={managers} setManagers={setManagers} {...permissions} />
    : <EmployeeScheduler me={me} people={people} teams={teams} plans={plans} setPlans={setPlans} onMine={onMine} holidays={holidays} />;
}