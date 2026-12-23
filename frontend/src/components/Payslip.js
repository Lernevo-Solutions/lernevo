import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, ChevronDown, Download, FileSpreadsheet, FileText, Layers, Mail, Pencil, Plus, Trash2, Users, Clock3, X } from "lucide-react";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import PayslipTypes, { evaluate } from "./PayslipTypes";
import "./Payslip.css";
import api from "../api";

const pad = (n) => String(n).padStart(2, "0");
const monthLabel = (value) => new Date(`${value}-01T00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errorText = (err) => err.response?.data?.detail || (err.response ? `Error ${err.response.status}` : `Server reach aagala (${err.message})`);
const MAILS = {
  "Default": { subject: "Your Payslip for {{pay_period}} — {{company_name}}", message: "Hi {{employee_name}},\n\nPlease find attached your payslip for {{pay_period}}. Net pay: {{net_pay}}.\n\nRegards,\n{{company_name}} HR Team" },
  "Custom": { subject: "Payslip enclosed for {{pay_period}}", message: "Hello {{employee_name}},\n\nAttached is your payslip for {{pay_period}}. Your net pay is {{net_pay}}.\n\nThank you,\n{{company_name}} HR Team" },
  "Salary statement": { subject: "Monthly salary statement | {{pay_period}}", message: "Dear {{employee_name}},\n\nYour salary statement for {{pay_period}} is attached. Net pay: {{net_pay}}.\n\nRegards,\n{{company_name}} HR Team" },
};

const STEPS = ["Check each employee's payroll data and payslip type.", "Approve the salary.", "Preview the payslip, then confirm generation. Generation never sends email.", "Choose an email template and preview the message.", "Confirm sending and check the result.", "Download, or retry failed emails."];
const fill = (text, e, month, company) => text.replace(/\{\{(employee_name|employee_id|pay_period|net_pay|company_name)\}\}/g, (_, k) => ({ employee_name: e.name, employee_id: e.code, pay_period: monthLabel(month), net_pay: money(e.net), company_name: company })[k]);

const WORKING_DAYS = 22;
const prorate = (list, days) => days === null || days === undefined || days === "" ? list
  : list.map((x) => x.type === "fixed" && ["basic", "hra", "special"].includes(x.id) ? { ...x, amount: (Number(x.amount) || 0) * Number(days) / WORKING_DAYS } : x);
const formula = (x, base) => x.type === "quantity" ? `${x.quantity || 0} × ${money(x.rate)}`
  : x.type === "percent" ? `${x.percent || 0}% of ${base.find((b) => b.id === x.baseId)?.name || money(x.baseValue)}` : "Fixed amount";

async function downloadSlip(slip, onError) {
  try {
    const { data } = await api.get("payslip/", { params: { pdf: slip.slipId }, responseType: "blob" });
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url; a.download = `${slip.number}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { onError("Could not download the payslip."); }
}

export default function Payslip() {
  const [data, setData] = useState(null);
  const [month, setMonth] = useState(months[0]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showTypes, setShowTypes] = useState(false);
  const [open, setOpen] = useState(null);
  const [deptFilter, setDeptFilter] = useState("");
  const [empFilter, setEmpFilter] = useState("");

  const notify = (m) => { setNotice(m); setTimeout(() => setNotice(""), 5000); };
  const load = useCallback(() => api.get("payslip/", { params: { month } }).then((r) => setData(r.data.state)).catch((e) => notify(errorText(e))), [month]);
  useEffect(() => { load(); }, [load]);

  // returns the response on success, null on failure
  const post = async (action, fields, done) => {
    setBusy(true);
    try {
      const r = (await api.post("payslip/", { action, month, ...fields })).data;
      setData(r.state); if (done) notify(done);
      return r;
    } catch (e) { notify(errorText(e)); return null; }
    finally { setBusy(false); }
  };

  const toast = notice && <div className="pay-toast" role="status">{notice}</div>;
  if (!data) return <div className="pay-admin-layout"><main className="pay-admin-main"><p>Loading payslips…</p></main>{toast}</div>;

  if (!data.isHr) return <div className="pay-admin-layout"><main className="pay-admin-main">
    <header className="pay-admin-heading"><div><p>Your payslips</p></div></header>
    <div className="pay-team-table-wrap"><table className="pay-team-table"><thead><tr><th>Pay period</th><th>Payslip no.</th><th>Net pay</th><th /></tr></thead><tbody>
      {data.mySlips.map((s) => <tr key={s.slipId}><td>{monthLabel(s.month)}</td><td>{s.number}</td><td><strong>{money(s.net)}</strong></td><td><button className="pay-btn pay-btn-quiet" onClick={() => downloadSlip(s, notify)}><Download size={15} />PDF</button></td></tr>)}
      {!data.mySlips.length && <tr><td colSpan="4" className="pay-team-empty">No payslips generated yet.</td></tr>}
    </tbody></table></div>
  </main>{toast}</div>;

  const { employees, teams, templates } = data;
  const generated = employees.filter((e) => e.status === "Generated");
  const groups = [...teams, { id: "", name: "Unassigned", typeId: "" }]
    .map((t) => ({ ...t, members: employees.filter((e) => e.teamId === t.id) }))
    .filter((t) => t.id || t.members.length);
  const person = employees.find((e) => e.userId === dialog?.userId);
  const ids = (list) => list.map((e) => e.userId);
  const openEmail = (list) => list.length ? setDialog({ type: "email", ids: ids(list), template: "Default" }) : notify("No generated payslips to send.");

  const exportData = (format, fields) => {
    if (!employees.length) return notify("No records to export.");
    const amounts = (e) => Object.fromEntries([...e.earnings, ...e.deductions].map((c) => [c.name, c.value]));
    const rows = employees.map((e) => ({
      ...(fields.details ? { Employee: e.name, "Employee ID": e.code, Email: e.email, Department: e.department, Status: e.status } : {}),
      ...(fields.breakdown ? { ...amounts(e), "Gross Earnings": e.gross, "Total Deductions": e.totalDeductions } : {}),
      ...(fields.net ? { "Net Pay": e.net } : {}),
    }));
    if (!Object.keys(rows[0]).length) return notify("Select at least one field.");
    if (format === "excel") { const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Payslips"); XLSX.writeFile(book, `payslips-${month}.xlsx`); }
    else {
      const doc = new jsPDF(); doc.setFontSize(14); doc.text(`${data.company} Payslips ${month}`, 15, 18); doc.setFontSize(9);
      let y = 30;
      rows.forEach((r) => {
        const lines = doc.splitTextToSize(Object.entries(r).map(([k, v]) => `${k}: ${v}`).join("  |  "), 180);
        if (y + lines.length * 5 > 285) { doc.addPage(); y = 20; }
        doc.text(lines, 15, y); y += lines.length * 5 + 3;
      });
      doc.save(`payslips-${month}.pdf`);
    }
    setDialog(null);
  };
  const teamName = (e) => teams.find((t) => t.id === e.teamId)?.name || "Unassigned";
  const openGenerate = (list) => setDialog({ type: "generate", ids: ids(list), userId: list[0].userId });
  const sendMail = async (userIds, mail) => {
    const r = await post("email", { userIds, ...mail });
    if (!r) return;
    const failedIds = r.state.employees.filter((e) => userIds.includes(e.userId) && e.emailStatus === "Failed").map((e) => e.userId);
    setDialog({ type: "emailResult", total: userIds.length, sent: r.result.sent, failed: r.result.failed, failedIds, mail });
  };

  return <div className="pay-admin-layout"><main className="pay-admin-main">
    <header className="pay-admin-heading"><div><p>Review, generate and send employee payslips.</p></div>{!showTypes && <div className="pay-header-actions">
      <button className="pay-btn pay-types-entry" onClick={() => setShowTypes(true)}><Layers size={16} />Payslip Types</button>
      <button className="pay-btn pay-btn-quiet" onClick={() => setDialog({ type: "team" })}><Plus size={16} />Add Team</button>
      <button className="pay-btn pay-btn-quiet" onClick={() => setDialog({ type: "how" })}>How It Works</button>
      <button className="pay-btn pay-btn-quiet" onClick={() => setDialog({ type: "export" })}><FileSpreadsheet size={16} />Export</button>
      <button className="pay-btn pay-btn-primary" onClick={() => openEmail(generated)}><Mail size={16} />Send Email</button>
    </div>}</header>

    {showTypes ? <PayslipTypes templates={templates} month={month} onBack={() => setShowTypes(false)} onSave={(t) => post("save_template", { id: t.id, earnings: t.earnings, deductions: t.deductions }, `${t.title} saved.`)} /> : <>
      <section className="pay-summary-grid">
        <Summary icon={<Users />} label="Total employees" value={employees.length} tone="blue" />
        <Summary icon={<FileText />} label="Generated payslips" value={generated.length} tone="green" />
        <Summary icon={<Clock3 />} label="Pending generation" value={employees.length - generated.length} tone="amber" />
        <Summary icon={<span className="pay-rupee">₹</span>} label="Net payroll" value={money(generated.reduce((s, e) => s + e.net, 0))} tone="violet" />
      </section>
      <section className="pay-team-section"><div className="pay-team-heading"><div><h2>Teams</h2></div><div className="pay-team-heading-controls"><label><CalendarDays size={16} /><select aria-label="Pay period" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label></div></div>
        <div className="pay-team-list">{groups.map((team) => {
          const isOpen = open === team.id;
          const ready = team.members.filter((e) => e.status === "Pending" && e.approval === "Approved");
          const done = team.members.filter((e) => e.status === "Generated");
          return <article className={`pay-team-card${isOpen ? " is-open" : ""}`} key={team.id || "none"}>
            <div className="pay-team-row">
              <button className="pay-team-toggle" aria-label={`Toggle ${team.name}`} aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : team.id); setDeptFilter(""); setEmpFilter(""); }}><ChevronDown className="pay-team-chevron" size={17} /></button>
              <span className="pay-team-icon"><Users size={19} /></span>
              <span className="pay-team-title-actions"><strong className="pay-team-name">{team.name}</strong>{team.id && <><button className="pay-row-action" aria-label={`Edit ${team.name}`} onClick={() => setDialog({ type: "team", team })}><Pencil size={13} /></button><button className="pay-row-action danger" aria-label={`Delete ${team.name}`} onClick={() => team.members.length ? notify(`${team.name} still has ${team.members.length} employee(s). Move or remove them first.`) : window.confirm(`Delete ${team.name}?`) && post("delete_team", { id: team.id }, "Team deleted.")}><Trash2 size={13} /></button></>}</span>
              <span className="pay-team-count">{team.members.length} employees</span>
              <span className="pay-team-type-badge">{templates.find((t) => t.id === team.typeId)?.title || "Not Assigned"}</span>
              <span className="pay-team-departments">{[...new Set([...(team.departments || []), ...team.members.map((e) => e.department).filter(Boolean)])].map((d) => <i key={d}>{d} ({team.members.filter((e) => e.department === d).length})</i>)}</span>
              <span className="pay-team-status generated"><FileText size={14} /><b>{done.length}</b><small>Generated</small></span>
              <span className="pay-team-status pending"><Clock3 size={14} /><b>{team.members.length - done.length}</b><small>Pending</small></span>
              <span className="pay-team-pay"><b>{money(team.members.reduce((s, e) => s + e.net, 0))}</b><small>Total net pay</small></span>
            </div>
            {isOpen && <div className="pay-team-content">
              <div className="pay-team-filters"><label className="pay-team-filter">Department<select value={deptFilter} onChange={(ev) => setDeptFilter(ev.target.value)}><option value="">All departments</option>{[...new Set(team.members.map((e) => e.department).filter(Boolean))].map((d) => <option key={d}>{d}</option>)}</select></label><label className="pay-team-filter">Employee<select value={empFilter} onChange={(ev) => setEmpFilter(ev.target.value)}><option value="">All employees</option>{team.members.map((e) => <option key={e.userId} value={e.userId}>{e.name}</option>)}</select></label><button className="pay-btn pay-btn-primary" disabled={busy || !ready.length} onClick={() => openGenerate(ready)}>Generate approved ({ready.length})</button><button className="pay-btn pay-btn-quiet" disabled={!done.length} onClick={() => openEmail(done)}><Mail size={15} />Email ({done.length})</button></div>
              <div className="pay-team-table-wrap"><table className="pay-team-table"><thead><tr><th>#</th><th>Employee</th><th>Payslip type</th><th>Department</th><th>Pay period</th><th>Net pay</th><th>Approval</th><th>Status</th><th>Email</th><th>Actions</th></tr></thead><tbody>
                {team.members.filter((e) => (!deptFilter || e.department === deptFilter) && (!empFilter || String(e.userId) === empFilter)).map((e, i) => <tr key={e.userId}>
                  <td>{i + 1}</td>
                  <td><span className="pay-team-person"><strong>{e.name}</strong><button aria-label={`Open ${e.name} payslip`} onClick={() => setDialog({ type: "slip", userId: e.userId })}><Plus size={14} /></button></span></td>
                  <td>{e.type || "Not Assigned"}<small>{e.typeSource}</small></td><td>{e.department || "—"}</td><td>{monthLabel(e.month)}</td><td><strong>{money(e.net)}</strong></td><td>{e.approval}</td>
                  <td><span className={`pay-status ${e.status === "Generated" ? "is-generated" : "is-pending"}`}>{e.status}</span></td><td>{e.emailStatus}</td>
                  <td><span className="pay-row-actions"><button className="pay-row-action" aria-label={`Edit ${e.name}`} onClick={() => setDialog({ type: "employee", userId: e.userId })}><Pencil size={13} /></button>{team.id && <button className="pay-row-action danger" aria-label={`Remove ${e.name} from ${team.name}`} onClick={() => window.confirm(`Remove ${e.name} from ${team.name}? Payslip history remains.`) && post("save_employee", { userId: e.userId, teamId: "", department: e.department, typeId: e.ownTypeId }, "Removed from team.")}><Trash2 size={13} /></button>}{e.status === "Generated" && <button className="pay-row-action" aria-label={`Download ${e.name} payslip`} onClick={() => downloadSlip(e, notify)}><Download size={13} /></button>}</span></td>
                </tr>)}
                {!team.members.length && <tr><td colSpan="10" className="pay-team-empty">No employees. Use an employee’s edit button to move them here.</td></tr>}
              </tbody></table></div>
            </div>}
          </article>;
        })}</div>
      </section>
    </>}
  </main>

    {dialog?.type === "slip" && person && <Modal wide title={`${person.name} · ${monthLabel(month)}`} close={() => setDialog(null)}>
      <SlipEditor key={`${person.userId}-${month}-${person.typeId}-${person.status}-${person.updatedAt}`} person={person} team={teamName(person)} company={data.company} busy={busy} post={post} notify={notify} onEmail={() => openEmail([person])} onGenerate={() => openGenerate([person])} onPreview={() => setDialog({ type: "preview", userId: person.userId })} />
    </Modal>}
    {dialog?.type === "team" && <Modal title={dialog.team ? "Edit Team" : "Add Team"} close={() => setDialog(null)}>
      <TeamForm busy={busy} team={dialog.team} templates={templates} departments={[...new Set([...employees.map((e) => e.department), ...teams.flatMap((t) => t.departments || [])].filter(Boolean))].sort()} onSubmit={async (v) => (await post("save_team", { id: dialog.team?.id, ...v }, "Team saved.")) && setDialog(null)} />
    </Modal>}
    {dialog?.type === "employee" && person && <Modal title={person.name} close={() => setDialog(null)}>
      <SimpleForm busy={busy} onSubmit={async (v) => (await post("save_employee", { userId: person.userId, ...v }, "Employee updated.")) && setDialog(null)} initial={{ teamId: person.teamId, department: person.department, typeId: person.ownTypeId }} fields={[["teamId", "Team", [["", "Unassigned"], ...teams.map((t) => [t.id, t.name])]], ["department", "Department"], ["typeId", "Payslip type", [["", "Use team default"], ...templates.map((t) => [t.id, t.title])]]]} />
    </Modal>}
    {dialog?.type === "email" && <Modal title="Send payslips by email" close={() => !busy && setDialog(null)}>
      <EmailForm employees={employees.filter((e) => dialog.ids.includes(e.userId))} month={month} company={data.company} sender={data.sender} busy={busy} onSend={(mail) => sendMail(dialog.ids, mail)} />
    </Modal>}
    {dialog?.type === "preview" && person && <Modal wide title="Payslip Preview" close={() => setDialog(null)}>
      <Preview person={person} month={month} company={data.company} team={teamName(person)} />
      <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => setDialog({ type: "slip", userId: person.userId })}>Close Preview</button>{person.status === "Generated" && <button className="pay-btn pay-btn-quiet" onClick={() => downloadSlip(person, notify)}><Download size={15} />Download PDF</button>}<button className="pay-btn pay-btn-primary" onClick={() => window.print()}>Print Payslip</button></div>
    </Modal>}
    {dialog?.type === "generate" && person && <Modal wide title={dialog.done ? "Payslips generated" : "Preview Payslips"} close={() => !busy && setDialog(null)}>
      {dialog.done ? <div className="pay-modal-body pay-success"><strong>{dialog.ids.length} payslip(s) generated. Email is not sent automatically.</strong>
        <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => setDialog(null)}>Return to Payslips</button><button className="pay-btn pay-btn-primary" onClick={() => setDialog({ type: "email", ids: dialog.ids })}><Mail size={16} />Send Email ({dialog.ids.length})</button></div></div>
        : <><div className="pay-review-layout"><aside className="pay-review-list"><strong>Selected employees ({dialog.ids.length})</strong>{employees.filter((e) => dialog.ids.includes(e.userId)).map((e) => <button key={e.userId} className={e.userId === person.userId ? "active" : ""} onClick={() => setDialog({ ...dialog, userId: e.userId })}><span><b>{e.name}</b><small>{e.code} · {e.department}</small></span><span>{money(e.net)}</span></button>)}</aside><div className="pay-review-preview"><Preview person={person} month={month} company={data.company} team={teamName(person)} /></div></div>
          <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="pay-btn pay-btn-primary" disabled={busy} onClick={async () => (await post("generate", { userIds: dialog.ids })) && setDialog({ ...dialog, done: true })}>{busy ? "Generating…" : `Confirm & Generate (${dialog.ids.length})`}</button></div></>}
    </Modal>}
    {dialog?.type === "emailResult" && <Modal title="Email delivery results" close={() => !busy && setDialog(null)}>
      <div className="pay-modal-body pay-success"><div className="pay-result-stats"><span>Total recipients <b>{dialog.total}</b></span><span>Successfully sent <b>{dialog.sent}</b></span><span>Failed <b>{dialog.failed}</b></span></div>
        <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => setDialog(null)}>Close</button>{dialog.failedIds.length > 0 && <button className="pay-btn pay-btn-primary" disabled={busy} onClick={() => sendMail(dialog.failedIds, dialog.mail)}>{busy ? "Retrying…" : "Retry Failed"}</button>}</div></div>
    </Modal>}
    {dialog?.type === "how" && <Modal title="How It Works" close={() => setDialog(null)}><div className="pay-modal-body"><ol className="pay-workflow">{STEPS.map((step, i) => <li key={step}><span>{i + 1}</span>{step}</li>)}</ol></div></Modal>}
    {dialog?.type === "export" && <Modal title="Export payslips" close={() => setDialog(null)}><ExportForm onExport={exportData} /></Modal>}
    {toast}
  </div>;
}

function TeamForm({ team, templates, departments, busy, onSubmit }) {
  const [v, setV] = useState({ name: team?.name || "", typeId: team?.typeId || "", departments: team?.departments || [], description: team?.description || "" });
  const toggle = (d) => setV({ ...v, departments: v.departments.includes(d) ? v.departments.filter((x) => x !== d) : [...v.departments, d] });
  return <form className="pay-management-dialog" onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}>
    <label className="pay-field">Team name<input className="pay-text-input" required maxLength={40} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
    <fieldset className="pay-management-departments"><legend>Departments</legend>{departments.map((d) => <label key={d}><input type="checkbox" checked={v.departments.includes(d)} onChange={() => toggle(d)} />{d}</label>)}{!departments.length && <small>No departments yet.</small>}</fieldset>
    <label className="pay-field">Payslip type<select value={v.typeId} onChange={(e) => setV({ ...v, typeId: e.target.value })}><option value="">Not Assigned</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
    <label className="pay-field">Description (optional)<textarea className="pay-message-input" rows="3" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></label>
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
  </form>;
}

function ExportForm({ onExport }) {
  const [fields, setFields] = useState({ details: true, breakdown: true, net: true });
  return <div className="pay-modal-body"><fieldset className="pay-export-fields">{[["details", "Employee details"], ["breakdown", "Earnings and deductions"], ["net", "Net pay"]].map(([k, label]) => <label key={k}><input type="checkbox" checked={fields[k]} onChange={() => setFields({ ...fields, [k]: !fields[k] })} />{label}</label>)}</fieldset>
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => onExport("pdf", fields)}><FileText size={16} />PDF</button><button className="pay-btn pay-btn-primary" onClick={() => onExport("excel", fields)}><FileSpreadsheet size={16} />Excel</button></div></div>;
}

function Preview({ person, month, company, team }) {
  const lines = (title, list, total) => <div className="pay-lines"><h3>{title}</h3>{list.map((c) => <div key={c.id}><span>{c.name}</span><span>{money(c.value)}</span></div>)}<div className="pay-lines-total"><strong>Total {title.toLowerCase()}</strong><strong>{money(total)}</strong></div></div>;
  const sum = (list) => list.reduce((t, c) => t + c.value, 0);
  return <div className="pay-slip">
    <div className="pay-slip-brand"><span><strong>{company}</strong></span><b>EMPLOYEE PAYSLIP</b></div>
    <div className="pay-slip-period"><strong>{monthLabel(month)}</strong><span>{person.number ? `Payslip No. · ${person.number}` : "Preview · not generated"}</span></div>
    <div className="pay-slip-details">{[["Employee", person.name], ["Employee ID", person.code], ["Department", person.department || "—"], ["Team", team], ["Payslip Type", person.type || "Not Assigned"], ["Joining Date", person.joining || "—"], ["Payment Date", person.paymentDate || "Not recorded"], ...(person.payableDays != null ? [["Payable Days", `${person.payableDays} / ${WORKING_DAYS}`]] : [])].map(([k, v]) => <div className="pay-info" key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>
    <div className="pay-slip-columns">{lines("Earnings", person.earnings, sum(person.earnings))}{lines("Deductions", person.deductions, sum(person.deductions))}</div>
    <div className="pay-net"><span>Net pay</span><strong>{money(sum(person.earnings) - sum(person.deductions))}</strong></div>
  </div>;
}

function Summary({ icon, label, value, tone }) { return <article className={`pay-summary pay-${tone}`}><div className="pay-summary-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong></article>; }

function Modal({ title, close, wide, children }) {
  return <div className="pay-overlay" onMouseDown={close}><section className={`pay-modal${wide ? " pay-workflow-modal" : ""}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
    <header className="pay-modal-header"><div><h2>{title}</h2></div><button className="pay-icon-button" aria-label="Close" onClick={close}><X size={18} /></button></header>{children}
  </section></div>;
}

function SimpleForm({ initial, fields, onSubmit, busy }) {
  const [values, setValues] = useState(initial);
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });
  return <form className="pay-management-dialog" onSubmit={(e) => { e.preventDefault(); onSubmit(values); }}>
    {fields.map(([key, label, options]) => <label className="pay-field" key={key}>{label}{options
      ? <select value={values[key]} onChange={set(key)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      : <input className="pay-text-input" required={key === "name"} maxLength={key === "name" ? 40 : 150} value={values[key]} onChange={set(key)} />}</label>)}
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
  </form>;
}

function SlipEditor({ person, team, company, busy, post, notify, onEmail, onGenerate, onPreview }) {
  const [earnings, setEarnings] = useState(person.earnings);
  const [deductions, setDeductions] = useState(person.deductions);
  const [dirty, setDirty] = useState(false);
  const [remark, setRemark] = useState("");
  const [tab, setTab] = useState("Earnings & Deductions");
  const [days, setDays] = useState(person.payableDays ?? "");
  const [editRemark, setEditRemark] = useState(null);
  const [editHistory, setEditHistory] = useState(null);
  const isFixed = person.type === "Fixed Pay";
  const base = isFixed ? prorate(earnings, days) : earnings;
  const locked = person.status === "Generated";
  const value = (item) => Math.round(evaluate(earnings.includes(item) ? base[earnings.indexOf(item)] : item, base) * 100) / 100;
  const sum = (list) => list.reduce((s, item) => s + value(item), 0);
  const userIds = [person.userId];
  const when = (d) => d ? new Date(d).toLocaleString("en-IN") : "—";

  const section = (title, list, setList) => {
    const change = (id, patch) => { setList(list.map((x) => x.id === id ? { ...x, ...patch } : x)); setDirty(true); };
    const input = (item, key, label) => <label><span>{label}</span><input type="number" min="0" step="0.01" disabled={locked} value={item[key] || ""} placeholder="0" onChange={(e) => change(item.id, { [key]: e.target.value })} /></label>;
    return <section className="pay-detail-panel"><h3>{title}</h3>
      {list.map((item) => <div className="pay-detail-amount-row is-editing" key={item.id}>
        <label><span>Component</span><input disabled={locked} value={item.name} onChange={(e) => change(item.id, { name: e.target.value })} /></label>
        {item.type === "quantity" ? <>{input(item, "quantity", "Quantity")}{input(item, "rate", "Rate (₹)")}</> : item.type === "percent" ? <>{input(item, "percent", "Percent (%)")}{!earnings.some((x) => x.id === item.baseId) && input(item, "baseValue", "Base (₹)")}</> : input(item, "amount", "Amount (₹)")}
        <strong>{money(value(item))}</strong>
        {!locked && <button className="pay-row-action danger" aria-label={`Delete ${item.name}`} onClick={() => { if (!window.confirm(`Delete ${item.name}?`)) return; setList(list.filter((x) => x.id !== item.id)); setDirty(true); }}><Trash2 size={12} /></button>}
      </div>)}
      {!locked && <button className="pay-btn pay-btn-quiet pay-small-add" onClick={() => { setList([...list, { id: `c-${Date.now()}`, name: "New component", type: "fixed", amount: 0 }]); setDirty(true); }}><Plus size={13} />Add</button>}
      <div className="pay-detail-total"><strong>Total {title}</strong><b>{money(sum(list))}</b></div>
    </section>;
  };

  return <div className="pay-employee-details-body">
    <section className="pay-employee-identity"><div className="pay-employee-main"><strong>{person.name}</strong><span>{person.email}</span></div><div className="pay-employee-meta">
      {[["Company", company], ["Employee ID", person.code], ["Department", person.department || "—"], ["Team", team], ["Pay period", monthLabel(person.month)], ["Payslip type", person.type || "Not Assigned"], ["Approval", person.approval], ["Status", person.status], ["Payslip no.", person.number || "—"], ["Email", person.emailStatus]].map(([k, v]) => <span key={k}><small>{k}</small><b>{v}</b></span>)}
    </div></section>
    {!person.typeId && !locked && <p className="pay-detail-note">Assign a payslip type to this employee or their team first.</p>}
    <div className="pay-employee-tabs" role="tablist">{["Earnings & Deductions", "Pay Calculation", "Remarks & History"].map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === "Earnings & Deductions" && <div className="pay-detail-columns">{section("Earnings", earnings, setEarnings)}{section("Deductions", deductions, setDeductions)}</div>}
    {tab === "Pay Calculation" && <div className="pay-calculation-table-wrap">
      {isFixed && <label className="pay-field">Payable days (out of {WORKING_DAYS}; empty = full month)<input className="pay-text-input" type="number" min="0" max={WORKING_DAYS} step="0.5" disabled={locked} value={days} onChange={(e) => { setDays(e.target.value); setDirty(true); }} /></label>}
      <table className="pay-calculation-table"><thead><tr><th>Description</th><th>Calculation</th><th>Amount</th></tr></thead><tbody>
        {[...earnings, ...deductions].map((x) => <tr key={`${x.id}-${x.name}`}><td>{x.name}</td><td>{formula(x, earnings)}{isFixed && days !== "" && earnings.includes(x) && x.type === "fixed" && ["basic", "hra", "special"].includes(x.id) ? ` × ${days}/${WORKING_DAYS} days` : ""}</td><td>{money(value(x))}</td></tr>)}
        {[["Total Earnings", sum(earnings)], ["Total Deductions", sum(deductions)], ["Final Net Pay", sum(earnings) - sum(deductions)]].map(([k, v]) => <tr className="pay-calculation-total" key={k}><td>{k}</td><td /><td>{money(v)}</td></tr>)}
      </tbody></table></div>}
    <div className="pay-detail-net"><span>Net Pay</span><strong>{money(sum(earnings) - sum(deductions))}</strong></div>
    {tab === "Remarks & History" && <><section className="pay-remarks-panel"><div className="pay-remarks-heading"><h3>Remarks</h3></div>
      {person.remarks.map((r) => <article className="pay-remark-item" key={r.id}><div><strong>{r.comment}</strong><small>{r.author} · {when(r.date)}</small></div><button className="pay-row-action" aria-label="Edit remark" onClick={() => { setEditRemark(r.id); setRemark(r.comment); }}><Pencil size={13} /></button><button className="pay-row-action danger" aria-label="Delete remark" onClick={() => window.confirm("Delete this remark?") && post("delete_remark", { id: r.id })}><Trash2 size={13} /></button></article>)}
      <textarea maxLength={1000} value={remark} placeholder="Write a remark…" aria-label="Remark" onChange={(e) => setRemark(e.target.value)} />
      <button className="pay-btn pay-btn-quiet" disabled={busy || !remark.trim() || dirty} onClick={async () => (await post(editRemark ? "edit_remark" : "add_remark", editRemark ? { id: editRemark, comment: remark } : { userIds, comment: remark }, "Remark saved.")) && (setRemark(""), setEditRemark(null))}>{editRemark ? "Save remark" : "Add remark"}</button>
      {editRemark && <button className="pay-btn pay-btn-quiet" onClick={() => { setEditRemark(null); setRemark(""); }}>Cancel edit</button>}
    </section>
    <section className="pay-history-panel"><div className="pay-history-heading"><h3>Payslip History</h3></div>
      <ol className="pay-history-list">{person.history.map((h) => <li key={h.id}><i /><div>{editHistory?.id === h.id
        ? <div className="pay-history-edit"><input aria-label="History action" value={editHistory.text} onChange={(e) => setEditHistory({ ...editHistory, text: e.target.value })} /><textarea aria-label="History comment" value={editHistory.comment} onChange={(e) => setEditHistory({ ...editHistory, comment: e.target.value })} /><span><button onClick={async () => (await post("edit_history", editHistory)) && setEditHistory(null)}>Save</button><button onClick={() => setEditHistory(null)}>Cancel</button></span></div>
        : <><span>{when(h.date)}</span><strong>{h.action}</strong><small>{h.author} {h.comment && `· ${h.comment}`}</small></>}</div>
        <span className="pay-row-actions"><button className="pay-row-action" aria-label="Edit history entry" onClick={() => setEditHistory({ id: h.id, text: h.action, comment: h.comment })}><Pencil size={12} /></button><button className="pay-row-action danger" aria-label="Delete history entry" onClick={() => window.confirm("Delete this history entry?") && post("delete_history", { id: h.id })}><Trash2 size={12} /></button></span></li>)}</ol>
      {!person.history.length && <p className="pay-detail-note">No history yet.</p>}
    </section></>}
    {person.slipId && <p className="pay-detail-note">Updated: {when(person.updatedAt)} · Approved: {when(person.approvedAt)}</p>}
    <footer className="pay-employee-modal-footer">
      {locked ? <><button className="pay-btn pay-btn-quiet" disabled={busy} onClick={() => window.confirm("Reopen this payslip? It must be approved and generated again.") && post("reopen", { userIds }, "Payslip reopened.")}>Reopen</button>
        <div><button className="pay-btn pay-btn-quiet" onClick={onPreview}>Preview Payslip</button><button className="pay-btn pay-btn-quiet" onClick={() => downloadSlip(person, notify)}><Download size={15} />Download PDF</button><button className="pay-btn pay-btn-primary" onClick={onEmail}><Mail size={15} />Send Email</button></div></>
        : <><button className="pay-btn pay-btn-quiet" disabled={busy || !dirty} onClick={() => {
          const bad = [...earnings, ...deductions].find((c) => !c.name.trim() || ["amount", "quantity", "rate", "percent", "baseValue"].some((k) => Number(c[k] || 0) < 0));
          if (bad) return notify("Every component needs a name and non-negative values.");
          post("save_slip", { userIds, earnings, deductions, ...(isFixed ? { payableDays: days } : {}) }, "Salary saved.");
        }}>Save</button>
          <div><button className="pay-btn pay-btn-quiet" disabled={dirty} onClick={onPreview}>Preview Payslip</button><button className="pay-btn pay-btn-quiet" disabled={busy || dirty || !person.typeId || person.approval === "Approved"} onClick={() => post("approve", { userIds }, "Approved.")}>Approve</button>
            <button className="pay-btn pay-btn-primary" disabled={busy || dirty || person.approval !== "Approved"} onClick={onGenerate}>Generate Payslip</button></div></>}
    </footer>
  </div>;
}

function EmailForm({ employees, month, company, sender, busy, onSend }) {
  const [name, setName] = useState("Default");
  const [mail, setMail] = useState(MAILS.Default);
  const [step, setStep] = useState("compose");
  const [attachPdf, setAttachPdf] = useState(true);
  const [previewId, setPreviewId] = useState(employees[0]?.userId);
  const person = employees.find((e) => e.userId === previewId) || employees[0];
  const chips = <div className="pay-recipient-chips">{employees.map((e) => <button key={e.userId} className={e.userId === previewId ? "active" : ""} onClick={() => setPreviewId(e.userId)}>{e.name} · {e.email || "no email"}</button>)}</div>;

  if (step === "confirm") return <div className="pay-modal-body pay-confirm"><Mail size={38} /><strong>{employees.some((e) => e.emailStatus === "Sent") ? "Resend" : "Send"} payslips to {employees.length} employee(s)?</strong><span>Each recipient gets only their own payslip.</span>{chips}
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" disabled={busy} onClick={() => setStep("compose")}>Cancel</button><button className="pay-btn pay-btn-primary" disabled={busy} onClick={() => onSend({ ...mail, attachPdf })}>{busy ? "Sending…" : "Confirm & Send"}</button></div></div>;

  if (step === "preview" && person) return <div className="pay-modal-body">{chips}<article className="pay-email-preview"><div><b>To</b><span>{person.name} &lt;{person.email}&gt;</span></div><div><b>Subject</b><span>{fill(mail.subject, person, month, company)}</span></div><pre>{fill(mail.message, person, month, company)}</pre></article>
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => setStep("compose")}>Back to Email</button><button className="pay-btn pay-btn-primary" onClick={() => setStep("confirm")}>Continue ({employees.length})</button></div></div>;

  return <div className="pay-email-body">
    <p className="pay-demo-callout">From: {sender || "not set in backend .env"}. Each employee gets their own email.</p>
    {chips}
    <label className="pay-field">Template<select value={name} onChange={(e) => { setName(e.target.value); setMail(MAILS[e.target.value]); }}>{Object.keys(MAILS).map((n) => <option key={n}>{n}</option>)}</select></label>
    <label className="pay-field">Subject<input className="pay-text-input" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} /></label>
    <label className="pay-field">Message<textarea className="pay-message-input" rows="7" value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} /></label>
    <label className="pay-attachment"><input type="checkbox" checked={attachPdf} onChange={(e) => setAttachPdf(e.target.checked)} /><span><b>Attach generated payslip PDF</b></span></label>
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-quiet" onClick={() => setStep("preview")}>Preview Email</button><button className="pay-btn pay-btn-primary" onClick={() => setStep("confirm")}>Send Email ({employees.length})</button></div>
  </div>;
}