import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronDown, Download, FileSpreadsheet, FileText, Layers, Mail, Pencil, Plus, Trash2, Users, Clock3, X } from "lucide-react";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import PayslipTypes, { evaluate } from "./PayslipTypes";
import "./Payslip.css";
import api from "../api";
import { OrgPicker } from "./Leavepermission";

const pad = (n) => String(n).padStart(2, "0");
const monthLabel = (value) => new Date(`${value}-01T00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errorText = (err) => err.response?.data?.detail || (err.response ? `Error ${err.response.status}` : `Server reach aagala (${err.message})`);
const MAILS = {
  "Default": { subject: "Your Payslip for {{pay_period}} — {{company_name}}", message: "Hi {{employee_name}},\n\nPlease find attached your payslip for {{pay_period}}. Net pay: {{net_pay}}.\n\nRegards,\n{{company_name}} HR Team" },
  "Salary statement": { subject: "Monthly salary statement | {{pay_period}}", message: "Dear {{employee_name}},\n\nYour salary statement for {{pay_period}} is attached. Net pay: {{net_pay}}.\n\nRegards,\n{{company_name}} HR Team" },
};

async function downloadSlip(slip, onError, org) {
  try {
    const { data } = await api.get("payslip/", { params: { pdf: slip.slipId, org: org || undefined }, responseType: "blob" });
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url; a.download = `${slip.number}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { onError("Could not download the payslip."); }
}

export default function Payslip({ organizationId }) {
  const [org, setOrg] = useState(organizationId || "");
  const [data, setData] = useState(null);
  const [month, setMonth] = useState(months[0]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);
  const [busy, setBusy] = useState(false);
  const [showTypes, setShowTypes] = useState(false);
  const [open, setOpen] = useState(null);

  const notify = (message, kind = "") => {
    clearTimeout(noticeTimer.current);
    setNotice({ message, kind });
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  };
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const load = useCallback(() => api.get("payslip/", { params: { month, org: org || undefined } }).then((r) => setData(r.data.state)).catch((e) => notify(errorText(e))), [month, org]);
  useEffect(() => { load(); }, [load]);

  // returns the response on success, null on failure
  const post = async (action, fields, done) => {
    setBusy(true);
    try {
      const r = (await api.post("payslip/", { action, month, ...fields }, { params: { org: org || undefined } })).data;
      setData(r.state); if (done) notify(done, action === "save_template" ? "template-success" : "");
      return r;
    } catch (e) { notify(errorText(e), action === "save_template" ? "template-error" : ""); return null; }
    finally { setBusy(false); }
  };

  const toast = notice && <div className={`pay-toast ${notice.kind ? `pay-toast-${notice.kind}` : ""}`} role={notice.kind === "template-error" ? "alert" : "status"}>
    {notice.kind === "template-success" && <CheckCircle2 className="pay-toast-icon" size={18} aria-hidden="true" />}
    <span>{notice.message}</span>
  </div>;
  if (!data) return <div className="pay-admin-layout"><main className="pay-admin-main"><p>Loading payslips…</p></main>{toast}</div>;

  const mySlips = <div className="pay-team-table-wrap"><table className="pay-team-table"><thead><tr><th>Pay period</th><th>Payslip no.</th><th>Net pay</th><th /></tr></thead><tbody>
      {data.mySlips.map((s) => <tr key={s.slipId}><td>{monthLabel(s.month)}</td><td>{s.number}</td><td><strong>{money(s.net)}</strong></td><td><button className="pay-btn pay-btn-quiet" onClick={() => downloadSlip(s, notify, org)}><Download size={15} />PDF</button></td></tr>)}
      {!data.mySlips.length && <tr><td colSpan="4" className="pay-team-empty">No payslips generated yet.</td></tr>}
    </tbody></table></div>;

  if (!data.isHr) return <div className="pay-admin-layout"><main className="pay-admin-main">
    <header className="pay-admin-heading"><div><p>Your payslips</p></div></header>
    {mySlips}
  </main>{toast}</div>;

  const { teams, templates, can, myId } = data;
  // Permission-granted staff cannot work on their own payslip; only HR can.
  const isOwnRowHidden = !["edit", "approve", "generate", "email", "manage"].every((k) => can[k]);
  const employees = isOwnRowHidden ? data.employees.filter((e) => e.userId !== myId) : data.employees;
  const generated = employees.filter((e) => e.status === "Generated");
  const groups = [...teams, { id: "", name: "Unassigned", typeId: "" }]
    .map((t) => ({ ...t, members: employees.filter((e) => e.teamId === t.id) }))
    .filter((t) => t.id || t.members.length);
  const person = employees.find((e) => e.userId === dialog?.userId);
  const ids = (list) => list.map((e) => e.userId);
  const openEmail = (list) => list.length ? setDialog({ type: "email", ids: ids(list), template: "Default" }) : notify("No generated payslips to send.");

  const exportData = (format) => {
    const rows = employees.map((e) => ({ Employee: e.name, "Employee ID": e.code, Email: e.email, Department: e.department, Status: e.status, "Gross Earnings": e.gross, "Total Deductions": e.totalDeductions, "Net Pay": e.net }));
    if (!rows.length) return notify("No records to export.");
    if (format === "excel") { const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Payslips"); XLSX.writeFile(book, `payslips-${month}.xlsx`); }
    else {
      const doc = new jsPDF(); doc.setFontSize(14); doc.text(`${data.company} Payslips ${month}`, 15, 18); doc.setFontSize(9);
      rows.forEach((r, i) => { if (i && i % 25 === 0) doc.addPage(); doc.text(`${r["Employee ID"]}  ${r.Employee}  ${r.Status}  Net Rs. ${r["Net Pay"]}`, 15, 30 + (i % 25) * 9); });
      doc.save(`payslips-${month}.pdf`);
    }
  };

  return <div className="pay-admin-layout"><main className="pay-admin-main">
    {!showTypes && <header className="pay-admin-heading"><div><p>Review, generate and send employee payslips.</p></div><div className="pay-header-actions">
      {can.manage && <button className="pay-btn pay-types-entry" onClick={() => setShowTypes(true)}><Layers size={16} />Payslip Types</button>}
      {can.manage && <button className="pay-btn pay-btn-quiet" onClick={() => setDialog({ type: "team" })}><Plus size={16} />Add Team</button>}
      <button className="pay-btn pay-btn-quiet" onClick={() => exportData("excel")}><FileSpreadsheet size={16} />Excel</button>
      <button className="pay-btn pay-btn-quiet" onClick={() => exportData("pdf")}><FileText size={16} />PDF</button>
      {can.email && <button className="pay-btn pay-btn-primary" onClick={() => openEmail(generated)}><Mail size={16} />Send Email</button>}
    </div></header>}

    {showTypes ? <PayslipTypes templates={templates} month={month} onBack={() => setShowTypes(false)} onSave={(t) => post("save_template", { id: t.id, earnings: t.earnings, deductions: t.deductions }, `${t.title} template saved successfully!`)} /> : <>
      <section className="pay-summary-grid">
        <Summary icon={<Users />} label="Total employees" value={employees.length} tone="blue" />
        <Summary icon={<FileText />} label="Generated payslips" value={generated.length} tone="green" />
        <Summary icon={<Clock3 />} label="Pending generation" value={employees.length - generated.length} tone="amber" />
        <Summary icon={<span className="pay-rupee">₹</span>} label="Net payroll" value={money(generated.reduce((s, e) => s + e.net, 0))} tone="violet" />
      </section>
      <section className="pay-team-section"><div className="pay-team-heading"><div><h2>Teams</h2></div><div className="pay-team-heading-controls">
        {!organizationId && data.orgs?.length > 0 && <div className="pay-team-org"><OrgPicker orgs={data.orgs} value={data.orgId} onChange={(id) => { setDialog(null); setOpen(null); setOrg(id); }} /></div>}
        <label className="pay-period-picker"><CalendarDays size={16} aria-hidden="true" /><select aria-label="Pay period" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label>
      </div></div>
        <div className="pay-team-list">{groups.map((team) => {
          const isOpen = open === team.id;
          const ready = team.members.filter((e) => e.status === "Pending" && e.approval === "Approved");
          const done = team.members.filter((e) => e.status === "Generated");
          return <article className={`pay-team-card${isOpen ? " is-open" : ""}`} key={team.id || "none"}>
            <div className="pay-team-row">
              <button className="pay-team-toggle" aria-label={`Toggle ${team.name}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : team.id)}><ChevronDown className="pay-team-chevron" size={17} /></button>
              <span className="pay-team-icon"><Users size={19} /></span>
              <span className="pay-team-title-actions"><strong className="pay-team-name">{team.name}</strong>{team.id && can.manage && <><button className="pay-row-action" aria-label={`Edit ${team.name}`} onClick={() => setDialog({ type: "team", team })}><Pencil size={13} /></button><button className="pay-row-action danger" aria-label={`Delete ${team.name}`} onClick={() => window.confirm(`Delete ${team.name}?`) && post("delete_team", { id: team.id }, "Team deleted.")}><Trash2 size={13} /></button></>}</span>
              <span className="pay-team-count">{team.members.length} employees</span>
              <span className="pay-team-type-badge">{templates.find((t) => t.id === team.typeId)?.title || "Not Assigned"}</span>
              <span className="pay-team-departments">{[...new Set(team.members.map((e) => e.department).filter(Boolean))].map((d) => <i key={d}>{d}</i>)}</span>
              <span className="pay-team-status generated"><FileText size={14} /><b>{done.length}</b><small>Generated</small></span>
              <span className="pay-team-status pending"><Clock3 size={14} /><b>{team.members.length - done.length}</b><small>Pending</small></span>
              <span className="pay-team-pay"><b>{money(team.members.reduce((s, e) => s + e.net, 0))}</b><small>Total net pay</small></span>
            </div>
            {isOpen && <div className="pay-team-content">
              <div className="pay-team-filters">{can.generate && <button className="pay-btn pay-btn-primary" disabled={busy || !ready.length} onClick={() => post("generate", { userIds: ids(ready) }, `${ready.length} payslip(s) generated.`)}>Generate approved ({ready.length})</button>}{can.email && <button className="pay-btn pay-btn-quiet" disabled={!done.length} onClick={() => openEmail(done)}><Mail size={15} />Email ({done.length})</button>}</div>
              <div className="pay-team-table-wrap"><table className="pay-team-table"><thead><tr><th>Employee</th><th>Payslip type</th><th>Department</th><th>Net pay</th><th>Approval</th><th>Status</th><th>Email</th><th>Actions</th></tr></thead><tbody>
                {team.members.map((e) => <tr key={e.userId}>
                  <td><span className="pay-team-person"><strong>{e.name}</strong><button aria-label={`Open ${e.name} payslip`} onClick={() => setDialog({ type: "slip", userId: e.userId })}><Plus size={14} /></button></span></td>
                  <td>{e.type || "Not Assigned"}<small>{e.typeSource}</small></td><td>{e.department || "—"}</td><td><strong>{money(e.net)}</strong></td><td>{e.approval}</td>
                  <td><span className={`pay-status ${e.status === "Generated" ? "is-generated" : "is-pending"}`}>{e.status}</span></td><td>{e.emailStatus}</td>
                  <td><span className="pay-row-actions">{can.manage && <button className="pay-row-action" aria-label={`Edit ${e.name}`} onClick={() => setDialog({ type: "employee", userId: e.userId })}><Pencil size={13} /></button>}{e.status === "Generated" && <button className="pay-row-action" aria-label={`Download ${e.name} payslip`} onClick={() => downloadSlip(e, notify, org)}><Download size={13} /></button>}</span></td>
                </tr>)}
                {!team.members.length && <tr><td colSpan="8" className="pay-team-empty">No employees. Use an employee’s edit button to move them here.</td></tr>}
              </tbody></table></div>
            </div>}
          </article>;
        })}</div>
      </section>
      {isOwnRowHidden && <section className="pay-team-section"><h2>Your payslips</h2>{mySlips}</section>}
    </>}
  </main>

    {dialog?.type === "slip" && person && <Modal wide title={`${person.name} · ${monthLabel(month)}`} close={() => setDialog(null)}>
     <SlipEditor can={can} key={`${person.userId}-${month}-${person.updatedAt}-${person.typeId}-${person.status}`} person={person} company={data.company} org={org} busy={busy} post={post} notify={notify} onEmail={() => openEmail([person])} />
    </Modal>}
    {dialog?.type === "team" && <Modal title={dialog.team ? "Edit Team" : "Add Team"} close={() => setDialog(null)}>
      <SimpleForm busy={busy} onSubmit={async (v) => (await post("save_team", { id: dialog.team?.id, ...v }, "Team saved.")) && setDialog(null)} initial={{ name: dialog.team?.name || "", typeId: dialog.team?.typeId || "" }} fields={[["name", "Team name"], ["typeId", "Payslip type", [["", "Not Assigned"], ...templates.map((t) => [t.id, t.title])]]]} />
    </Modal>}
    {dialog?.type === "employee" && person && <Modal title={person.name} close={() => setDialog(null)}>
      <SimpleForm busy={busy} onSubmit={async (v) => (await post("save_employee", { userId: person.userId, ...v }, "Employee updated.")) && setDialog(null)} initial={{ teamId: person.teamId, department: person.department, typeId: person.ownTypeId }} fields={[["teamId", "Team", [["", "Unassigned"], ...teams.map((t) => [t.id, t.name])]], ["department", "Department"], ["typeId", "Payslip type", [["", "Use team default"], ...templates.map((t) => [t.id, t.title])]]]} />
    </Modal>}
    {dialog?.type === "email" && <Modal title="Send payslips by email" close={() => !busy && setDialog(null)}>
      <EmailForm employees={employees.filter((e) => dialog.ids.includes(e.userId))} sender={data.sender} busy={busy} onSend={async (mail) => {
        const r = await post("email", { userIds: dialog.ids, ...mail });
        if (r) { setDialog(null); notify(`Email sent: ${r.result.sent}, failed: ${r.result.failed}`); }
      }} />
    </Modal>}
    {toast}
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

function SlipEditor({ can, person, company, org, busy, post, notify, onEmail }) {
  const [earnings, setEarnings] = useState(person.earnings);
  const [deductions, setDeductions] = useState(person.deductions);
  const [dirty, setDirty] = useState(false);
  const [remark, setRemark] = useState("");
  const locked = person.status === "Generated";
  const readOnly = locked || !can.edit;
  const value = (item) => Math.round(evaluate(item, earnings) * 100) / 100;
  const sum = (list) => list.reduce((s, item) => s + value(item), 0);
  const userIds = [person.userId];
  const when = (d) => d ? new Date(d).toLocaleString("en-IN") : "—";

  const section = (title, list, setList) => {
    const change = (id, patch) => { setList(list.map((x) => x.id === id ? { ...x, ...patch } : x)); setDirty(true); };
    const input = (item, key, label) => <label><span>{label}</span><input type="number" min="0" step="0.01" disabled={readOnly} value={item[key] || ""} placeholder="0" onChange={(e) => change(item.id, { [key]: e.target.value })} /></label>;
    return <section className="pay-detail-panel"><h3>{title}</h3>
      {list.map((item) => <div className="pay-detail-amount-row is-editing" key={item.id}>
        <label><span>Component</span><input disabled={readOnly} value={item.name} onChange={(e) => change(item.id, { name: e.target.value })} /></label>
        {item.type === "quantity" ? <>{input(item, "quantity", "Quantity")}{input(item, "rate", "Rate (₹)")}</> : item.type === "percent" ? <>{input(item, "percent", "Percent (%)")}{!earnings.some((x) => x.id === item.baseId) && input(item, "baseValue", "Base (₹)")}</> : input(item, "amount", "Amount (₹)")}
        <strong>{money(value(item))}</strong>
        {!readOnly && <button className="pay-row-action danger" aria-label={`Delete ${item.name}`} onClick={() => { setList(list.filter((x) => x.id !== item.id)); setDirty(true); }}><Trash2 size={12} /></button>}
      </div>)}
      {!readOnly && <button className="pay-btn pay-btn-quiet pay-small-add" onClick={() => { setList([...list, { id: `c-${Date.now()}`, name: "New component", type: "fixed", amount: 0 }]); setDirty(true); }}><Plus size={13} />Add</button>}
      <div className="pay-detail-total"><strong>Total {title}</strong><b>{money(sum(list))}</b></div>
    </section>;
  };

  return <div className="pay-employee-details-body">
    <section className="pay-employee-identity"><div className="pay-employee-main"><strong>{person.name}</strong><span>{person.email}</span></div><div className="pay-employee-meta">
      {[["Company", company], ["Employee ID", person.code], ["Department", person.department || "—"], ["Payslip type", person.type || "Not Assigned"], ["Approval", person.approval], ["Status", person.status], ["Payslip no.", person.number || "—"], ["Email", person.emailStatus]].map(([k, v]) => <span key={k}><small>{k}</small><b>{v}</b></span>)}
    </div></section>
    {!person.typeId && !locked && <p className="pay-detail-note">Assign a payslip type to this employee or their team first.</p>}
    <div className="pay-detail-columns">{section("Earnings", earnings, setEarnings)}{section("Deductions", deductions, setDeductions)}</div>
    <div className="pay-detail-net"><span>Net Pay</span><strong>{money(sum(earnings) - sum(deductions))}</strong></div>
    <section className="pay-remarks-panel"><div className="pay-remarks-heading"><h3>Remarks</h3></div>
      {person.remarks.map((r) => <article className="pay-remark-item" key={r.id}><div><strong>{r.comment}</strong><small>{r.author} · {when(r.date)}</small></div>{can.edit && <button className="pay-row-action danger" aria-label="Delete remark" onClick={() => post("delete_remark", { id: r.id })}><Trash2 size={13} /></button>}</article>)}
      {can.edit && <><textarea maxLength={1000} value={remark} placeholder="Write a remark…" aria-label="Remark" onChange={(e) => setRemark(e.target.value)} />
      <button className="pay-btn pay-btn-quiet" disabled={busy || !remark.trim() || dirty} onClick={() => post("add_remark", { userIds, comment: remark }, "Remark saved.")}>Add remark</button></>}
    </section>
    {person.slipId && <p className="pay-detail-note">Updated: {when(person.updatedAt)} · Approved: {when(person.approvedAt)}</p>}
    <footer className="pay-employee-modal-footer">
      {locked ? <>{can.edit ? <button className="pay-btn pay-btn-quiet" disabled={busy} onClick={() => window.confirm("Reopen this payslip? It must be approved and generated again.") && post("reopen", { userIds }, "Payslip reopened.")}>Reopen</button> : <span />}
        <div><button className="pay-btn pay-btn-quiet" onClick={() => downloadSlip(person, notify, org)}><Download size={15} />Download PDF</button>{can.email && <button className="pay-btn pay-btn-primary" onClick={onEmail}><Mail size={15} />Send Email</button>}</div></>
        : <>{can.edit ? <button className="pay-btn pay-btn-quiet" disabled={busy || !dirty} onClick={() => post("save_slip", { userIds, earnings, deductions }, "Salary saved.")}>Save</button> : <span />}
          <div>{can.approve && <button className="pay-btn pay-btn-quiet" disabled={busy || dirty || !person.typeId || person.approval === "Approved"} onClick={() => post("approve", { userIds }, "Approved.")}>Approve</button>}
            {can.generate && <button className="pay-btn pay-btn-primary" disabled={busy || dirty || person.approval !== "Approved"} onClick={() => post("generate", { userIds }, "Payslip generated.")}>Generate Payslip</button>}</div></>}
    </footer>
  </div>;
}

function EmailForm({ employees, sender, busy, onSend }) {
  const [name, setName] = useState("Default");
  const [mail, setMail] = useState(MAILS.Default);
  return <div className="pay-email-body">
    <p className="pay-demo-callout">From: {sender || "not set in backend .env"}. Each employee gets only their own payslip PDF.</p>
    <div className="pay-recipient-chips">{employees.map((e) => <span key={e.userId}>{e.name} · {e.email || "no email"}</span>)}</div>
    <label className="pay-field">Template<select value={name} onChange={(e) => { setName(e.target.value); setMail(MAILS[e.target.value]); }}>{Object.keys(MAILS).map((n) => <option key={n}>{n}</option>)}</select></label>
    <label className="pay-field">Subject<input className="pay-text-input" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} /></label>
    <label className="pay-field">Message<textarea className="pay-message-input" rows="7" value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} /></label>
    <div className="pay-modal-actions"><button className="pay-btn pay-btn-primary" disabled={busy} onClick={() => onSend(mail)}>{busy ? "Sending…" : `Send (${employees.length})`}</button></div>
  </div>;
}
