import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, CalendarDays, Clock3, Coins, FileText, Layers, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import "./PayslipTypes.css";

const makeItem = (id, name) => ({ id, name, type: "fixed", amount: 0, percent: 0, baseId: "", quantity: 0, rate: 0 });
const ICONS = [BriefcaseBusiness, CalendarDays, Clock3, Coins, Layers, FileText];

const currency = (value) => `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;
const clone = (value) => JSON.parse(JSON.stringify(value));
export const evaluate = (item, allItems, seen = []) => {
  if (item.type === "percent") {
    const base = allItems.find((candidate) => candidate.id === item.baseId);
    if (base && (base.id === item.id || seen.includes(base.id))) return 0;
    const baseAmount = base ? evaluate(base, allItems, [...seen, item.id]) : Number(item.baseValue || 0);
    return (baseAmount * Number(item.percent || 0)) / 100;
  }
  if (item.type === "quantity") return Number(item.quantity || 0) * Number(item.rate || 0);
  return Number(item.amount || 0);
};
const logicLabel = (item, allItems) => {
  if (item.type === "percent") return `${item.percent}% of ${allItems.find((candidate) => candidate.id === item.baseId)?.name || item.baseName || "selected base"}`;
  if (item.type === "quantity") return "Quantity × rate";
  return "Fixed amount as entered";
};
const exampleLabel = (item, allItems) => {
  if (item.type === "percent") return `${currency(allItems.find((candidate) => candidate.id === item.baseId) ? evaluate(allItems.find((candidate) => candidate.id === item.baseId), allItems) : item.baseValue)} × ${item.percent}%`;
  if (item.type === "quantity") return `${Number(item.quantity || 0)} × ${currency(item.rate)}`;
  return currency(item.amount);
};

export default function PayslipTypes({ templates, onBack, onSave }) {
  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState("preview");
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const [rowDraft, setRowDraft] = useState(null);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const active = templates.find((config) => config.id === activeId);
  const totals = useMemo(() => {
    if (!draft) return { earnings: 0, deductions: 0, net: 0 };
    const earnings = draft.earnings.reduce((sum, item) => sum + evaluate(item, draft.earnings), 0);
    const deductions = draft.deductions.reduce((sum, item) => sum + evaluate(item, draft.earnings), 0);
    return { earnings, deductions, net: earnings - deductions };
  }, [draft]);
  useEffect(() => {
    if (!activeId) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || savingRef.current) return;
      if (dirty && !window.confirm("Discard your unsaved template edits?")) return;
      setActiveId(null); setDraft(null); setEditing(null); setRowDraft(null); setError(""); setDirty(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeId, dirty]);

  const openTemplate = (id) => { setActiveId(id); setDraft(clone(templates.find((config) => config.id === id))); setTab("preview"); setEditing(null); setError(""); setDirty(false); };
  const closeTemplate = (discard = false) => {
    if (savingRef.current) return;
    if (dirty && !discard && !window.confirm("Discard your unsaved template edits?")) return;
    setActiveId(null); setDraft(null); setEditing(null); setRowDraft(null); setError(""); setDirty(false);
  };
  const startEdit = (section, item) => { setEditing(`${section}:${item.id}`); setRowDraft(clone(item)); setError(""); };
  const saveRow = (section) => {
    const item = rowDraft;
    if (!item.name.trim()) return setError("Enter a component name.");
    if (item.type === "percent" && (item.percent === "" || !Number.isFinite(Number(item.percent)) || Number(item.percent) < 0 || Number(item.percent) > 100)) return setError("Enter a percentage from 0 to 100.");
    if (item.type === "percent" && !item.baseId && (item.baseValue === "" || !Number.isFinite(Number(item.baseValue)) || Number(item.baseValue) < 0)) return setError("Enter a valid non-negative base amount.");
    if (item.type === "quantity" && (![item.quantity, item.rate].every((value) => value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0))) return setError("Quantity and rate must be valid non-negative numbers.");
    if (item.type === "fixed" && (item.amount === "" || !Number.isFinite(Number(item.amount)) || Number(item.amount) < 0)) return setError("Enter a valid non-negative amount.");
    if (item.type === "percent" && item.baseId === item.id) return setError("A component cannot use itself as its calculation base.");
    if (section === "earnings") {
      const candidateRows = draft.earnings.map((row) => row.id === item.id ? item : row);
      const candidateById = Object.fromEntries(candidateRows.map((row) => [row.id, row]));
      const cycles = (id, path = new Set()) => { const row = candidateById[id]; if (!row || row.type !== "percent" || !row.baseId) return false; if (path.has(row.baseId)) return true; const next = new Set(path); next.add(id); return cycles(row.baseId, next); };
      if (candidateRows.some((row) => cycles(row.id))) return setError("This rule would create a circular calculation. Choose a different base.");
    }
    setDraft((current) => ({ ...current, [section]: current[section].map((row) => row.id === item.id ? { ...item, name: item.name.trim() } : row) }));
    setEditing(null); setRowDraft(null); setError(""); setDirty(true);
  };
  const addRow = (section) => {
    const id = `${section}-${Date.now()}`;
    setDraft((current) => ({ ...current, [section]: [...current[section], makeItem(id, section === "earnings" ? "New Earning" : "New Deduction")] }));
    setEditing(`${section}:${id}`); setRowDraft(makeItem(id, section === "earnings" ? "New Earning" : "New Deduction")); setDirty(true);
  };
  const removeRow = (section, item) => {
    if (section === "earnings" && draft.earnings.some((row) => row.type === "percent" && row.baseId === item.id)) { setError(`Another component uses ${item.name} as its calculation base. Update that rule before removing this component.`); return; }
    if (!window.confirm(`Remove ${item.name} from this template?`)) return;
    setDraft((current) => ({ ...current, [section]: current[section].filter((row) => row.id !== item.id) })); setDirty(true);
  };
  const saveTemplate = async () => {
    if (savingRef.current || editing || !draft) return;
    const all = [...draft.earnings, ...draft.deductions];
    const invalidReference = all.find((item) => item.type === "percent" && item.baseId && !draft.earnings.some((earning) => earning.id === item.baseId));
    if (invalidReference) { setError(`${invalidReference.name} refers to a missing earning component.`); return; }
    const earningsById = Object.fromEntries(draft.earnings.map((item) => [item.id, item]));
    const hasCycle = (id, seen = new Set()) => { const item = earningsById[id]; if (!item || item.type !== "percent" || !item.baseId) return false; if (seen.has(id) || seen.has(item.baseId)) return true; const next = new Set(seen); next.add(id); return hasCycle(item.baseId, next); };
    if (draft.earnings.some((item) => hasCycle(item.id))) { setError("Calculation rules cannot refer to each other in a circular loop."); return; }
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await onSave(draft);
      if (result) {
        savingRef.current = false;
        closeTemplate(true);
      }
    } catch {
      setError("Could not save the template. Please try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return <section className="pt-page" aria-label="Payslip types">
    <div className="pt-page-top"><button className="pt-back" onClick={onBack}><ArrowLeft size={16}/>Back to Payslips</button><span className="pt-session-note">Template configuration</span></div>
    <div className="pt-title"><span className="pay-eyebrow">HR OPERATIONS</span><h2>Payslip Types</h2><p>Manage payslip templates for different payment structures.</p></div>
    <div className="pt-grid">{templates.map((config, index) => {
      const item = config; const Icon = ICONS[index % ICONS.length]; const count = config.earnings.length + config.deductions.length;
      return <article key={item.id} className="pt-card" tabIndex="0" aria-label={`Open ${config.title} template`} onClick={() => openTemplate(item.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openTemplate(item.id); } }}><span className="pt-card-icon"><Icon size={19}/></span><h3>{config.title}</h3><p>{config.description}</p><span className="pt-components">{count} components</span><button className="pt-view" onClick={(event) => { event.stopPropagation(); openTemplate(item.id); }}>View Template</button></article>;
    })}</div>

    {active && draft && <div className="pt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTemplate(); }}><section className="pt-modal" role="dialog" aria-modal="true" aria-labelledby="pt-modal-title" onMouseDown={(event) => event.stopPropagation()}>
      <header className="pt-modal-head"><div className="pt-modal-identity"><span className="pt-card-icon"><FileText size={20}/></span><div><h2 id="pt-modal-title">{draft.title}</h2><p>{draft.description}</p></div></div><button className="pt-close" aria-label="Close template" disabled={saving} onClick={() => closeTemplate()}><X size={19}/></button></header>
      <div className="pt-tabs" role="tablist" aria-label="Template information"><button role="tab" disabled={saving} aria-selected={tab === "preview"} className={tab === "preview" ? "is-active" : ""} onClick={() => setTab("preview")}>Template Preview</button><button role="tab" disabled={saving} aria-selected={tab === "details"} className={tab === "details" ? "is-active" : ""} onClick={() => setTab("details")}>Calculation Details</button></div>
      <div className="pt-modal-content" inert={saving}>
        {tab === "preview" ? <>
          <div className="pt-ledger-grid"><Ledger title="Earnings" tone="earning" items={draft.earnings} allEarnings={draft.earnings} editing={editing} rowDraft={rowDraft} error={error} setRowDraft={setRowDraft} startEdit={startEdit} saveRow={saveRow} cancelEdit={() => { setEditing(null); setRowDraft(null); setError(""); }} removeRow={removeRow} onAdd={() => addRow("earnings")}/><Ledger title="Deductions" tone="deduction" items={draft.deductions} allEarnings={draft.earnings} editing={editing} rowDraft={rowDraft} error={error} setRowDraft={setRowDraft} startEdit={startEdit} saveRow={saveRow} cancelEdit={() => { setEditing(null); setRowDraft(null); setError(""); }} removeRow={removeRow} onAdd={() => addRow("deductions")}/></div>
          <div className="pt-net"><span><small>NET PAY</small><strong>{currency(totals.net)}</strong></span><p>{currency(totals.earnings)} total earnings − {currency(totals.deductions)} total deductions</p></div>
        </> : <>
          <div className="pt-detail-intro"><strong>How this template calculates payroll</strong><span>Values below update as you edit the components.</span></div>
          <CalculationTable title="Earnings calculation" tone="earning" items={draft.earnings} allEarnings={draft.earnings} onEdit={(item) => { setTab("preview"); startEdit("earnings", item); }}/>
          <CalculationTable title="Deduction calculation" tone="deduction" items={draft.deductions} allEarnings={draft.earnings} onEdit={(item) => { setTab("preview"); startEdit("deductions", item); }}/>
          <div className="pt-final-calc"><div><span>Gross earnings</span><b>{currency(totals.earnings)}</b></div><span className="pt-operator">−</span><div><span>Total deductions</span><b>{currency(totals.deductions)}</b></div><span className="pt-operator">=</span><div className="is-net"><span>Net pay</span><b>{currency(totals.net)}</b></div></div>
          <p className="pt-config-note">Calculation rules are configurable for this template. Percentage rules use the selected earning component as their base; quantity rules multiply quantity by rate.</p>
        </>}
        {error && <p className="pt-error" role="alert">{error}</p>}
      </div>
      <footer className="pt-footer"><span>{editing ? "Save or cancel the component edit to continue." : "Saved templates apply to pending payslips."}</span><div><button className="pt-cancel" disabled={saving} onClick={() => closeTemplate(true)}>Cancel</button><button className="pt-save" disabled={Boolean(editing) || saving} onClick={saveTemplate}><Save size={15}/>{saving ? "Saving…" : "Save Template"}</button></div></footer>
    </section></div>}
  </section>;
}

function Ledger({ title, tone, items, allEarnings, editing, rowDraft, error, setRowDraft, startEdit, saveRow, cancelEdit, removeRow, onAdd }) {
  const total = items.reduce((sum, item) => sum + evaluate(item, allEarnings), 0);
  const section = tone === "earning" ? "earnings" : "deductions";
  return <section className={`pt-ledger pt-${tone}`}><header><h3>{title}</h3><span>{items.length} items</span></header><div className="pt-ledger-labels"><span>Component</span><span>Calculation</span><span>Amount</span><span/></div>{items.map((item) => {
    const isEditing = editing === `${section}:${item.id}`;
    return <div className={`pt-line${isEditing ? " is-editing" : ""}`} key={item.id}>
      {isEditing ? <div className="pt-edit-row"><label>Component<input autoFocus value={rowDraft.name} onChange={(event) => setRowDraft({ ...rowDraft, name: event.target.value })}/></label><label>Calculation<select value={rowDraft.type} onChange={(event) => setRowDraft({ ...rowDraft, type: event.target.value })}><option value="fixed">Fixed Amount</option><option value="percent">Percentage</option><option value="quantity">Quantity × Rate</option></select></label>{rowDraft.type === "fixed" && <label>Amount (₹)<input type="number" min="0" step="0.01" value={rowDraft.amount} onChange={(event) => setRowDraft({ ...rowDraft, amount: event.target.value })}/></label>}{rowDraft.type === "percent" && <><label>Rate (%)<input type="number" min="0" max="100" step="0.01" value={rowDraft.percent} onChange={(event) => setRowDraft({ ...rowDraft, percent: event.target.value })}/></label><label>Based on<select value={rowDraft.baseId} onChange={(event) => setRowDraft({ ...rowDraft, baseId: event.target.value })}><option value="">{rowDraft.baseName || "Custom base amount"}</option>{allEarnings.filter((earning) => earning.id !== rowDraft.id).map((earning) => <option key={earning.id} value={earning.id}>{earning.name}</option>)}</select></label>{!rowDraft.baseId && <label>Base amount (₹)<input type="number" min="0" step="0.01" value={rowDraft.baseValue || 0} onChange={(event) => setRowDraft({ ...rowDraft, baseValue: event.target.value })}/></label>}</>}{rowDraft.type === "quantity" && <><label>Quantity<input type="number" min="0" step="0.01" value={rowDraft.quantity} onChange={(event) => setRowDraft({ ...rowDraft, quantity: event.target.value })}/></label><label>Rate (₹)<input type="number" min="0" step="0.01" value={rowDraft.rate} onChange={(event) => setRowDraft({ ...rowDraft, rate: event.target.value })}/></label></>}<span className="pt-edit-actions"><button onClick={() => saveRow(section)} aria-label={`Save ${rowDraft.name}`}><Save size={14}/>Save</button><button onClick={cancelEdit}>Cancel</button>{error && <small>{error}</small>}</span></div> : <><span className="pt-line-name">{item.name}</span><span className="pt-line-logic">{logicLabel(item, allEarnings)}</span><strong>{currency(evaluate(item, allEarnings))}</strong><span className="pt-row-actions"><button aria-label={`Edit ${item.name}`} title="Edit component" onClick={() => startEdit(section, item)}><Pencil size={14}/></button><button aria-label={`Remove ${item.name}`} title="Remove component" onClick={() => removeRow(section, item)}><Trash2 size={14}/></button></span></>}
    </div>;
  })}<button className="pt-add" onClick={onAdd}><Plus size={14}/>Add {tone === "earning" ? "Earning" : "Deduction"} Component</button><div className="pt-ledger-total"><span>Total {title}</span><strong>{currency(total)}</strong></div></section>;
}

function CalculationTable({ title, tone, items, allEarnings, onEdit }) {
  const section = tone === "earning" ? "earnings" : "deductions";
  return <section className={`pt-calc-section pt-${tone}`}><h3>{title}</h3><div className="pt-table-scroll"><table><thead><tr><th>Component</th><th>Calculation Logic</th><th>Example</th><th>Current Value</th><th>Action</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.name}</td><td>{logicLabel(item, allEarnings)}</td><td>{exampleLabel(item, allEarnings)}</td><td>{currency(evaluate(item, allEarnings))}</td><td><button className="pt-rule-edit" aria-label={`Edit ${item.name} calculation rule`} onClick={() => onEdit(item)}><Pencil size={13}/>Edit</button></td></tr>)}{!items.length && <tr><td colSpan="5" className="pt-empty">No components configured.</td></tr>}</tbody></table></div></section>;
}
