import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, CalendarDays, Check, ChevronDown, CircleAlert, ClipboardCheck, Filter, Flag, MessageSquare, MoreHorizontal, Pencil, Plus, Search, Target, Trash2, TrendingUp, Users, X } from "lucide-react";
import "./GoalsReview.css";
import api from "../api";
import { OrgPicker } from "./Leavepermission";

const targetStatuses = ["Completed", "On Track", "At Risk", "Not Started"];
const statusColors = { Completed: "#08a66a", "On Track": "#1685f8", "At Risk": "#f28a26", "Not Started": "#94a3b8" };
const initialForm = { title: "", description: "", employeeId: "", department: "", type: "Individual", category: "Performance", target: "", progress: 0, statusOverride: null, dueDate: "2026-12-31" };

function GoalOptionSelect({ label, value, options, onChange, emptyMessage }) {
  const id = useId(), trigger = useRef(null), menu = useRef(null);
  const [open, setOpen] = useState(false), [active, setActive] = useState(0), [position, setPosition] = useState(null);
  const selected = options.find(option => option.value === value);
  const show = () => { setActive(Math.max(0, options.findIndex(option => option.value === value))); setOpen(true); };
  const choose = option => { if (option) onChange(option.value); setOpen(false); trigger.current?.focus(); };

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = event => {
      if (event?.target === menu.current) return;
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - 8, above = rect.top - 8;
      const flip = below < Math.min(220, above);
      setPosition({ left: rect.left, width: rect.width, maxHeight: Math.max(40, Math.min(240, flip ? above : below)),
        ...(flip ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }) });
    };
    const outside = event => { if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false); };
    place();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);

  const positioned = Boolean(position);
  useLayoutEffect(() => {
    const list = menu.current, item = list?.children[active];
    if (!list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }, [open, active, positioned]);

  return <label>{label}<button ref={trigger} type="button" className="gr-option-select" role="combobox" aria-label={label}
    aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
    onClick={() => open ? setOpen(false) : show()} onKeyDown={event => {
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        if (!open) { show(); return; }
        setActive(index => event.key === "Home" ? 0 : event.key === "End" ? Math.max(0, options.length - 1) : Math.max(0, Math.min(options.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
      } else if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
      else if ((event.key === "Enter" || event.key === " ") && open) { event.preventDefault(); choose(options[active]); }
      else if (event.key === "Tab") setOpen(false);
    }}><span>{selected?.label || ""}</span><ChevronDown size={15} aria-hidden="true" /></button>
    {open && position && createPortal(<div ref={menu} id={`${id}-list`} role="listbox" aria-label={label} className="gr-option-select-menu" style={position}
      onMouseDown={event => { event.preventDefault(); event.stopPropagation(); }} onClick={event => event.stopPropagation()}>
      {!options.length && <div className="gr-option-select-empty" role="status">{emptyMessage || `No ${label.toLowerCase()}s available`}</div>}
      {options.map((option, index) => <div key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value === value}
        className={index === active ? "active" : ""} onClick={() => choose(option)}>{option.label}</div>)}
    </div>, document.body)}
  </label>;
}
const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const computedStatus = (goal) => {
  if (Number(goal.progress) >= 100) return "Completed";
  if (Number(goal.progress) <= 0) return "Not Started";
  if (["On Track", "At Risk"].includes(goal.statusOverride)) return goal.statusOverride;
  if (goal.dueDate && goal.dueDate < new Date().toISOString().slice(0, 10)) return "At Risk";
  return goal.status === "At Risk" ? "At Risk" : "On Track";
};
const goalPeriod = (goal) => {
  const date = new Date(`${goal.dueDate}T12:00:00`);
  return { month: date.toLocaleDateString("en-US", { month: "short", year: "numeric" }), quarter: `Q${Math.ceil((date.getMonth() + 1) / 3)} ${date.getFullYear()}` };
};

export default function GoalsReview({ organizationId }) {
  const [org, setOrg] = useState(organizationId || "");
  const [orgList, setOrgList] = useState({ orgs: [], orgId: "" });
  const orgQuery = { params: { org: org || undefined } };
  const [goals, setGoals] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [optionsState, setOptionsState] = useState("loading");
  const [myName, setMyName] = useState("");
  const [me, setMe] = useState("");
  const [canManageReviews, setCanManageReviews] = useState(false);
  const [canUpdateReviews, setCanUpdateReviews] = useState(false);
  const [reviewDetail, setReviewDetail] = useState(null);
  const [reviewDetailError, setReviewDetailError] = useState("");
  const [cycle, setCycle] = useState(null);
  const employeeFor = (id) => employees.find((person) => person.id === id) || { id: "", name: "Unknown", department: "", role: "" };
  const [currentRole, setCurrentRole] = useState(() => {
    try { return localStorage.getItem("lv-role") || "Super Admin"; } catch { return "Super Admin"; }
  });
  const [reviewQuestions, setReviewQuestions] = useState([]);
  const isSuperAdmin = ["superadmin", "super_admin", "super admin"].includes(String(currentRole).toLowerCase().replace(/\s+/g, " ").trim()) || String(currentRole).toLowerCase().replace(/[\s_-]/g, "") === "superadmin";
  const [tab, setTab] = useState("Overview");
  const [reviewPeriod, setReviewPeriod] = useState("None");
  const [department, setDepartment] = useState("All Departments");
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All Statuses");
  const [sortBy, setSortBy] = useState("dueDate");
  const [sortDirection, setSortDirection] = useState("asc");
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [updateText, setUpdateText] = useState("");
  const [progressDraft, setProgressDraft] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(1);
  const [menuGoal, setMenuGoal] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [questionDraft, setQuestionDraft] = useState("");
  const [reviewForm, setReviewForm] = useState({ achievement: "", challenges: "", support: "", improve: "", rating: 4, finalStatus: "On Track", feedback: "", answers: {}, selfSubmitted: false, managerSubmitted: false });
  const availablePeriods = useMemo(() => {
    const years = [...new Set(goals.map((goal) => goal.dueDate.slice(0, 4)).filter((year) => /^\d{4}$/.test(year)))].sort();
    const periodYears = years.length ? years : [String(new Date().getFullYear())];
    const months = periodYears.flatMap((year) => Array.from({ length: 12 }, (_, monthIndex) => {
      const monthDate = new Date(Number(year), monthIndex, 1);
      const value = monthDate.toLocaleDateString("en-US", { month: "short", year: "numeric" });
      return { value, label: value };
    }));
    const quarters = periodYears.flatMap((year) => Array.from({ length: 4 }, (_, quarterIndex) => {
      const firstMonth = quarterIndex * 3;
      const value = `Q${quarterIndex + 1} ${year}`;
      const range = Array.from({ length: 3 }, (_, offset) => new Date(Number(year), firstMonth + offset, 1).toLocaleDateString("en-US", { month: "short" })).join(" – ");
      return { value, label: `${value} (${range})` };
    }));
    return { months, quarters };
  }, [goals]);
  const periodTabLabel = reviewPeriod === "All Periods" ? "Period View" : reviewPeriod === "Monthly" ? "Monthly View" : reviewPeriod === "Quarterly" ? "Quarterly View" : `${reviewPeriod} View`;
  const periodDescription = reviewPeriod === "All Periods" ? "all periods" : reviewPeriod === "Monthly" ? "monthly goal records" : reviewPeriod === "Quarterly" ? "quarterly goal records" : reviewPeriod;
  const periodGoals = useMemo(() => {
    if (reviewPeriod === "All Periods") return goals;
    if (reviewPeriod === "Monthly" || reviewPeriod === "Quarterly") return goals;
    return goals.filter((goal) => {
      const period = goalPeriod(goal);
      return period.month === reviewPeriod || period.quarter === reviewPeriod;
    });
  }, [goals, reviewPeriod]);
  useEffect(() => {
    const syncRole = () => {
      try { setCurrentRole(localStorage.getItem("lv-role") || "Super Admin"); } catch { setCurrentRole("Super Admin"); }
    };
    window.addEventListener("lv-role", syncRole);
    window.addEventListener("storage", syncRole);
    return () => {
      window.removeEventListener("lv-role", syncRole);
      window.removeEventListener("storage", syncRole);
    };
  }, []);
  const apply = (data) => {
    setGoals(data.goals); setEmployees(data.employees); setReviewQuestions(data.questions);
    setMe(data.me); setCanManageReviews(Boolean(data.canManageReviews)); setCanUpdateReviews(Boolean(data.can?.update));

    setOrgList({ orgs: data.orgs || [], orgId: data.orgId });
    setCycle(data.cycle); setMyName(data.myName); setSelectedEmployee((current) => current || data.me);
  };
  const fail = (err) => notify(err.response?.data?.detail || (err.response ? `Error ${err.response.status}: ${err.config?.url}` : `Server reach aagala (${err.message})`));
  const act = (action, data = {}) => api.post("goals/", { ...data, action }, orgQuery).then((r) => { apply(r.data); return true; }).catch((err) => { fail(err); return false; });
  useEffect(() => {
    let current = true;
    setOptionsState("loading");
    setEmployees([]);
    api.get("goals/", orgQuery).then((r) => {
      if (current) { apply(r.data); setOptionsState("ready"); }
    }).catch((err) => {
      if (current) { setOptionsState("error"); fail(err); }
    });
    return () => { current = false; };
  }, [org]);
  useEffect(() => {
    if (modal?.kind !== "view-review") return undefined;
    let current = true;
    setReviewDetail(null);
    setReviewDetailError("");
    api.get("goals/", { params: { org: org || undefined, review_goal: modal.id } }).then(({ data }) => {
      if (current) setReviewDetail(data);
    }).catch((error) => {
      if (current) setReviewDetailError(error.response?.data?.detail || "Could not load this review.");
    });
    return () => { current = false; };
  }, [modal?.kind, modal?.id, org]);
  useEffect(() => {
    if (!menuGoal) return undefined;
    const closeOutside = (event) => {
      if (!event.target.closest?.(".gr-action-portal, .gr-action-trigger")) setMenuGoal(null);
    };
    const closeForViewportChange = () => setMenuGoal(null);
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("scroll", closeForViewportChange, true);
    window.addEventListener("resize", closeForViewportChange);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("scroll", closeForViewportChange, true);
      window.removeEventListener("resize", closeForViewportChange);
    };
  }, [menuGoal]);
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(""), 6000); };
  const filteredGoals = useMemo(() => goals.filter((goal) => {
    const person = employeeFor(goal.employeeId);
    const query = search.trim().toLowerCase();
    return (department === "All Departments" || goal.department === department) && (filterStatus === "All Statuses" || computedStatus(goal) === filterStatus) && (!query || `${goal.title} ${person.name} ${goal.department}`.toLowerCase().includes(query));
  }).sort((a, b) => {
    const value = (goal) => ({ title: goal.title, employee: employeeFor(goal.employeeId).name, department: goal.department, type: goal.type, progress: goal.progress, status: computedStatus(goal), dueDate: goal.dueDate })[sortBy];
    const comparison = typeof value(a) === "number" ? value(a) - value(b) : String(value(a)).localeCompare(String(value(b)));
    return sortDirection === "asc" ? comparison : -comparison;
  }), [goals, employees, department, filterStatus, search, sortBy, sortDirection]);
  const stats = useMemo(() => ({ total: filteredGoals.length, completed: filteredGoals.filter((g) => computedStatus(g) === "Completed").length, onTrack: filteredGoals.filter((g) => computedStatus(g) === "On Track").length, atRisk: filteredGoals.filter((g) => computedStatus(g) === "At Risk").length, notStarted: filteredGoals.filter((g) => computedStatus(g) === "Not Started").length }), [filteredGoals]);
  const pageGoals = filteredGoals.slice((page - 1) * 6, page * 6);
  const openCreate = (goal = null) => { setForm(goal ? { ...goal, statusOverride: goal.statusOverride || null } : { ...initialForm, employeeId: employees[0]?.id || "", department: employees[0]?.department || "" }); setModal(goal ? { kind: "edit", id: goal.id } : { kind: "create" }); };
  const saveGoal = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    const data = { ...form, id: modal.kind === "edit" ? modal.id : null, department: form.department || employeeFor(form.employeeId).department };
    if (await act("goal_save", data)) { setModal(null); notify(modal.kind === "edit" ? "Goal updated" : "Goal created"); }
  };
  const showGoal = (goal, kind = "details", section = goal.employeeId === me ? "self" : "manager") => {
    setEditingGoalId(null);
    if (kind === "progress") {
      setProgressDraft(Math.min(100, Math.max(0, Number(goal.progress) || 0)));
      setUpdateText("");
    }
    setModal({ kind, id: goal.id, section });
    if (kind === "view-review") {
      setReviewDetail(null);
      setReviewDetailError("");
      return;
    }
    setEditingQuestionId(null);
    setQuestionDraft("");
    const savedReview = goal.review || {};
    setReviewForm({ rating: 4, selfSubmitted: false, managerSubmitted: false, ...savedReview, finalStatus: savedReview.finalStatus || computedStatus(goal), answers: { ...(savedReview.answers || {}) } });
  };
  const canStartSelfReview = (goal) => canUpdateReviews && (goal.employeeId === me || canManageReviews);
  const reviewChoices = goals.filter((goal) => canStartSelfReview(goal) && !goal.review?.selfSubmitted);
  const startReview = () => {
    if (reviewChoices.length === 1) showGoal(reviewChoices[0], "review", "self");
    else if (reviewChoices.length) setModal({ kind: "select-review" });
  };
  const saveReview = async (event, submitted) => {
    event.preventDefault();
    if (!selectedGoal) return;
    const { rating, finalStatus, answers } = reviewForm;
    if (await act("review", { id: selectedGoal.id, section: modal.section, rating, finalStatus, answers, submitted })) { setModal(null); notify(submitted ? "Goal review submitted" : "Goal review saved"); }
  };
  const saveInlineProgress = async (goal) => {
    const value = Number(progressDraft);
    if (!Number.isInteger(value) || value < 0 || value > 100) return notify("Enter a percentage from 0 to 100");
    if (await act("progress", { id: goal.id, progress: value, description: "Progress percentage updated from the Goals table." })) { setEditingGoalId(null); notify("Goal progress updated"); }
  };
  const openActionMenu = (event, goalId) => {
    if (menuGoal === goalId) { setMenuGoal(null); return; }
    const bounds = event.currentTarget.getBoundingClientRect();
    const menuWidth = 172;
    const menuHeight = 180;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, bounds.right - menuWidth));
    const top = bounds.bottom + menuHeight + 8 > window.innerHeight ? Math.max(8, bounds.top - menuHeight - 8) : bounds.bottom + 8;
    setMenuPosition({ top, left });
    setMenuGoal(goalId);
  };
  const addReviewQuestion = (section) => { const label = window.prompt("New question")?.trim(); if (label) act("question_add", { section, label }); };
  const saveQuestionEdit = async (id) => {
    if (questionDraft.trim() && await act("question_update", { id, label: questionDraft.trim() })) { setEditingQuestionId(null); setQuestionDraft(""); }
  };
  const cancelQuestionEdit = () => { setEditingQuestionId(null); setQuestionDraft(""); };
  const removeReviewQuestion = (id) => { if (window.confirm("Delete this question?")) act("question_delete", { id }); };
  const stageIndex = ["GOAL_SETTING", "PROGRESS_TRACKING", "SELF_REVIEW", "MANAGER_REVIEW", "CLOSED"].indexOf(cycle?.stage);
  const renderReviewQuestions = (section) => reviewQuestions.filter((question) => question.section === section).map((question) => (
    <div key={question.id} className="gr-review-question">
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {isSuperAdmin && editingQuestionId === question.id ? <>
          <input autoFocus aria-label="Review question" value={questionDraft} onChange={(event) => setQuestionDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); saveQuestionEdit(question.id); } if (event.key === "Escape") cancelQuestionEdit(question); }} />
          <button type="button" className="gr-icon-btn" aria-label="Save question" disabled={!questionDraft.trim()} onClick={() => saveQuestionEdit(question.id)}><Check size={15} /></button>
          <button type="button" className="gr-icon-btn" aria-label="Cancel question edit" onClick={() => cancelQuestionEdit(question)}><X size={15} /></button>
        </> : <>
          <span style={{ flex: 1, color: "#3f5070", fontSize: 13, fontWeight: 600 }}>{question.label}</span>
          {isSuperAdmin && <button type="button" className="gr-icon-btn" aria-label={`Edit question: ${question.label}`} onClick={() => { setEditingQuestionId(question.id); setQuestionDraft(question.label); }}><Pencil size={14} /></button>}
          {isSuperAdmin && <button type="button" className="gr-icon-btn" aria-label={`Delete question: ${question.label}`} onClick={() => removeReviewQuestion(question.id)}><Trash2 size={14} /></button>}
        </>}
      </div>
      <textarea aria-label={question.label} readOnly={modal?.section !== section} value={reviewForm.answers?.[question.id] ?? reviewForm[question.id] ?? ""} placeholder={question.placeholder} onChange={(event) => setReviewForm((current) => ({ ...current, answers: { ...(current.answers || {}), [question.id]: event.target.value } }))} />
    </div>
  ));
  const selectedGoal = modal?.id ? goals.find((goal) => goal.id === modal.id) : null;
  const menuGoalRecord = menuGoal ? goals.find((goal) => goal.id === menuGoal) : null;

  const Status = ({ value }) => <span className={`gr-status gr-status-${value.toLowerCase().replaceAll(" ", "-")}`}><i />{value}</span>;
  const GoalTable = ({ rows = pageGoals }) => <div className="gr-table-wrap"><table className="gr-table"><thead><tr>{[["employee", "Employee"], ["department", "Department"], ["type", "Type"], ["title", "Goal"], ["progress", "Progress"], ["status", "Status"], ["dueDate", "Due Date"]].map(([key, label]) => <th key={key}><button className="gr-sort-button" onClick={() => { setSortDirection(sortBy === key && sortDirection === "asc" ? "desc" : "asc"); setSortBy(key); }}>{label}<span>{sortBy === key ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}</span></button></th>)}<th>Actions</th></tr></thead><tbody>{rows.map((goal) => { const person = employeeFor(goal.employeeId); return <tr key={goal.id}><td><span className="gr-person"><span className="gr-avatar">{person.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>{person.name}</span></td><td>{goal.department}</td><td>{goal.type}</td><td><button className="gr-goal-name" onClick={() => showGoal(goal)}>{goal.title}</button><small>{goal.description}</small></td><td>{editingGoalId === goal.id ? <div className="gr-progress-editing"><div className="gr-progress"><b>{progressDraft}%</b><span><i style={{ width: `${progressDraft}%` }} /></span></div><input aria-label={`Progress percentage for ${goal.title}`} type="number" min="0" max="100" step="1" value={progressDraft} onChange={(event) => setProgressDraft(Math.min(100, Math.max(0, Number(event.target.value) || 0)))} /><div className="gr-progress-edit-actions"><button type="button" className="gr-button primary" onClick={() => saveInlineProgress(goal)}>Save</button><button type="button" className="gr-button subtle" onClick={() => setEditingGoalId(null)}>Cancel</button></div></div> : <div className="gr-progress-cell"><div className="gr-progress"><b>{goal.progress}%</b><span><i style={{ width: `${goal.progress}%` }} /></span></div></div>}</td><td><Status value={computedStatus(goal)} /></td><td>{formatDate(goal.dueDate)}</td><td className="gr-action-cell"><button type="button" className="gr-icon-btn gr-action-trigger" aria-label={`Actions for ${goal.title}`} aria-expanded={menuGoal === goal.id} onClick={(event) => openActionMenu(event, goal.id)}><MoreHorizontal size={17} /></button></td></tr>; })}{rows.length === 0 && <tr><td colSpan="8" className="gr-empty">No goals match these filters.</td></tr>}</tbody></table></div>;

  return <div className="goals-review-page">
    {!organizationId && <OrgPicker orgs={orgList.orgs} value={orgList.orgId} onChange={(id) => { setModal(null); setSelectedEmployee(""); setOrg(id); }} />}
    <header className="gr-page-head"><div><div className="gr-eyebrow">PEOPLE &amp; PERFORMANCE</div><h1>Goals Review</h1><p>Set, track and review employee goals to align individual growth with company objectives.</p></div><div className="gr-head-controls"><label className="gr-review-period">Review Period<select value={reviewPeriod} onChange={(event) => { const selectedPeriod = event.target.value; setReviewPeriod(selectedPeriod); if (selectedPeriod === "None" && tab === "Period View") setTab("Overview"); }}><option>None</option><option>All Periods</option><option>Monthly</option><option>Quarterly</option><optgroup label="Months">{availablePeriods.months.map((period) => <option value={period.value} key={period.value}>{period.label}</option>)}</optgroup><optgroup label="Quarters">{availablePeriods.quarters.map((period) => <option value={period.value} key={period.value}>{period.label}</option>)}</optgroup></select></label><label className="gr-select"><Users size={15} /><select value={department} onChange={(event) => { setDepartment(event.target.value); setPage(1); }}><option>All Departments</option>{[...new Set(employees.map((person) => person.department))].map((name) => <option key={name}>{name}</option>)}</select><ChevronDown size={14} /></label><button className="gr-button primary" onClick={() => openCreate()}><Plus size={17} /> Set Goals</button></div></header>
    <nav className="gr-tabs" aria-label="Goals review sections">{["Overview", "Team Goals", "My Goals", "Reviews", ...(reviewPeriod !== "None" ? ["Period View"] : [])].map((name) => <button key={name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>{name === "Period View" ? periodTabLabel : name}{name === "Reviews" && <span className="gr-tab-count">6</span>}</button>)}</nav>
    {tab === "Overview" && <>
      <section className="gr-kpis">{[{ label: "Total Goals", value: stats.total, foot: "12% from last quarter", icon: Target, tone: "blue" }, { label: "On Track", value: stats.onTrack, foot: `${stats.total ? Math.round(stats.onTrack / stats.total * 100) : 0}% of total goals`, icon: TrendingUp, tone: "green" }, { label: "At Risk", value: stats.atRisk, foot: `${stats.total ? Math.round(stats.atRisk / stats.total * 100) : 0}% of total goals`, icon: CircleAlert, tone: "orange" }, { label: "Completed", value: stats.completed, foot: `${stats.total ? Math.round(stats.completed / stats.total * 100) : 0}% of total goals`, icon: Flag, tone: "purple" }].map(({ label, value, foot, icon: Icon, tone }) => <article className={`gr-kpi ${tone}`} key={label}><span className="gr-kpi-icon"><Icon size={22} /></span><div><span>{label}</span><strong>{value}</strong><small>{label === "Total Goals" && <ArrowUpRight size={13} />}{foot}</small></div></article>)}</section>
      <section className="gr-card gr-goal-list"><div className="gr-list-head"><div><h2>Goals</h2><p>Monitor goals and progress across your organization</p></div><div className="gr-list-tools"><label className="gr-search"><Search size={15} /><input value={search} placeholder="Search goals, employees..." onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label><label className="gr-filter"><Filter size={14} /><select value={filterStatus} onChange={(event) => { setFilterStatus(event.target.value); setPage(1); }}><option>All Statuses</option>{targetStatuses.map((s) => <option key={s}>{s}</option>)}</select></label></div></div><div className="gr-segment-tabs"><button className="active">All Goals ({filteredGoals.length})</button><button onClick={() => { setTab("Team Goals"); }}>My Team ({goals.length})</button><button onClick={() => setTab("My Goals")}>My Goals ({goals.filter((goal) => goal.employeeId === selectedEmployee).length})</button></div><GoalTable /><div className="gr-pagination"><span>Showing {filteredGoals.length ? (page - 1) * 6 + 1 : 0}–{Math.min(page * 6, filteredGoals.length)} of {filteredGoals.length} goals</span><div><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button disabled={page * 6 >= filteredGoals.length} onClick={() => setPage(page + 1)}>Next</button></div></div></section>
    </>}
    {tab === "Team Goals" && <section className="gr-card gr-view-panel"><div className="gr-view-heading"><div><span className="gr-eyebrow">TEAM PERFORMANCE</span><h2>Team Goals</h2><p>Review progress and support your team in reaching their goals.</p></div><label className="gr-search"><Search size={15} /><input value={search} placeholder="Search goals, employees..." onChange={(event) => setSearch(event.target.value)} /></label></div><div className="gr-summary-strip"><span><b>{stats.total}</b> goals across <b>{employees.length}</b> employees</span><span><b>{stats.completed}</b> completed</span><span><b>{stats.atRisk}</b> need attention</span></div><GoalTable rows={filteredGoals} /></section>}
    {tab === "My Goals" && <section className="gr-view-panel"><div className="gr-view-heading"><div><span className="gr-eyebrow">EMPLOYEE WORKSPACE</span><h2>My Goals</h2><p>View your commitments and share a progress update.</p></div><label className="gr-select"><Users size={15} /><select value={selectedEmployee} onChange={(event) => setSelectedEmployee(event.target.value)}>{employees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select><ChevronDown size={14} /></label></div><div className="gr-kpis gr-my-kpis">{[{ label: "My Total Goals", value: goals.filter((goal) => goal.employeeId === selectedEmployee).length }, { label: "On Track", value: goals.filter((goal) => goal.employeeId === selectedEmployee && computedStatus(goal) === "On Track").length }, { label: "At Risk", value: goals.filter((goal) => goal.employeeId === selectedEmployee && computedStatus(goal) === "At Risk").length }, { label: "Completed", value: goals.filter((goal) => goal.employeeId === selectedEmployee && computedStatus(goal) === "Completed").length }].map((card) => <article className="gr-mini-stat" key={card.label}><span>{card.label}</span><b>{card.value}</b></article>)}</div><div className="gr-my-goals">{goals.filter((goal) => goal.employeeId === selectedEmployee).map((goal) => <article className="gr-card gr-my-goal" key={goal.id}><div className="gr-my-goal-top"><span className="gr-goal-symbol"><Target size={19} /></span><Status value={computedStatus(goal)} /></div><h3>{goal.title}</h3><p>{goal.description}</p><div className="gr-my-outcome"><span>Target outcome</span><b>{goal.target}</b></div><div className="gr-my-progress"><div><span>Progress</span><b>{goal.progress}%</b></div><div className="gr-progress-track"><i style={{ width: `${goal.progress}%` }} /></div></div><div className="gr-my-meta"><span><CalendarDays size={14} /> Due {formatDate(goal.dueDate)}</span><span>Next: {goal.keyResults.find((result) => !result.done)?.title || "Goal achieved"}</span></div><div className="gr-my-updated">Last update · {goal.updates[goal.updates.length - 1]?.text || "No updates yet"}</div><div className="gr-my-actions"><button className="gr-button subtle" onClick={() => showGoal(goal)}>View Details</button><button className="gr-button primary" onClick={() => showGoal(goal, "progress")}>Update Progress</button><button className="gr-icon-btn" onClick={() => showGoal(goal, "review")} aria-label="View feedback"><MessageSquare size={16} /></button></div></article>)}</div></section>}
    {tab === "Period View" && reviewPeriod !== "None" && <section className="gr-view-panel"><div className="gr-view-heading"><div><span className="gr-eyebrow">GOALS BY REVIEW PERIOD</span><h2>{periodTabLabel}</h2><p>{periodGoals.length} goal records for {periodDescription}.</p></div></div><GoalTable rows={periodGoals} /></section>}
    {tab === "Reviews" && <section className="gr-view-panel"><div className="gr-view-heading"><div><span className="gr-eyebrow">END OF CYCLE</span><h2>Reviews &amp; Feedback</h2><p>Reflect on outcomes and share clear, actionable feedback.</p></div><button className="gr-button primary" disabled={!reviewChoices.length} onClick={startReview}><ClipboardCheck size={16} /> Start a Review</button></div><div className="gr-review-stats">{[{ label: "Reviews Due", value: goals.filter((goal) => !goal.review).length }, { label: "Pending Employee Self-Reviews", value: goals.filter((goal) => !goal.review).length }, { label: "Pending Manager Reviews", value: goals.filter((goal) => goal.review && !goal.review.managerSubmitted).length }, { label: "Completed Goal Reviews", value: goals.filter((goal) => goal.review?.managerSubmitted).length }].map((card) => <article className="gr-card" key={card.label}><span>{card.label}</span><b>{card.value}</b></article>)}</div><article className="gr-card gr-cycle"><div className="gr-card-title"><div><h2>Review Cycle</h2><p>{cycle?.name} · Current stage: {["Goal Setting", "Progress Tracking", "Employee Self-Review", "Manager Review", "Goal Cycle Closed"][["GOAL_SETTING", "PROGRESS_TRACKING", "SELF_REVIEW", "MANAGER_REVIEW", "CLOSED"].indexOf(cycle?.stage)]}</p></div><Status value="On Track" /></div><div className="gr-cycle-steps">{["Goal Setting", "Progress Tracking", "Employee Self-Review", "Manager Review", "Goal Cycle Closed"].map((step, index) => <div className={index < stageIndex ? "done" : index === stageIndex ? "current" : ""} key={step}><span>{index < stageIndex ? <Check size={14} /> : index + 1}</span><b>{step}</b></div>)}</div></article><article className="gr-card gr-goal-list"><div className="gr-list-head"><div><h2>Goal Reviews</h2><p>Complete self and manager reviews for the period.</p></div><label className="gr-search"><Search size={15} /><input value={search} placeholder="Search employee or goal..." onChange={(event) => setSearch(event.target.value)} /></label></div><div className="gr-table-wrap"><table className="gr-table gr-review-table"><thead><tr><th>Employee / Goal</th><th>Target</th><th>Actual Result</th><th>Achievement</th><th>Self-Review</th><th>Manager Review</th><th>Final Status</th><th>Action</th></tr></thead><tbody>{filteredGoals.slice(0, 12).map((goal) => <tr key={goal.id}><td><span className="gr-person"><span className="gr-avatar">{employeeFor(goal.employeeId).name.slice(0, 1)}</span>{employeeFor(goal.employeeId).name}</span><small>{goal.title}</small></td><td>{goal.target}</td><td>{goal.actual}</td><td>{goal.progress}%</td><td>{goal.review?.selfSubmitted ? <Status value="Completed" /> : <span className="gr-pending">Awaiting Self Review</span>}</td><td>{goal.review?.managerSubmitted ? <Status value="Completed" /> : <span className="gr-pending">Pending</span>}</td><td><Status value={goal.review?.finalStatus || computedStatus(goal)} /></td><td>{goal.review?.selfSubmitted ? <><button className="gr-button mini" onClick={() => showGoal(goal, "view-review")}>View Review</button>{canManageReviews && goal.employeeId !== me && <button className="gr-button mini" onClick={() => showGoal(goal, "review", "manager")}>Manager Review</button>}</> : canStartSelfReview(goal) ? <button className="gr-button mini" onClick={() => showGoal(goal, "review", "self")}>{goal.review ? "Continue Review" : "Start Review"}</button> : null}</td></tr>)}</tbody></table></div></article></section>}

    {modal && <div className="gr-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setModal(null)}><section className="gr-modal" role="dialog" aria-modal="true" aria-labelledby="gr-modal-title"><header className="gr-modal-head"><div><span className="gr-eyebrow">GOALS REVIEW</span><h2 id="gr-modal-title">{modal.kind === "create" ? "Set a New Goal" : modal.kind === "edit" ? "Edit Goal" : modal.kind === "delete" ? "Delete Goal" : modal.kind === "progress" ? "Update Progress" : modal.kind === "review" ? "Goal Review & Feedback" : modal.kind === "view-review" ? "View Review" : modal.kind === "select-review" ? "Select a Goal to Review" : "Goal Details"}</h2></div><button className="gr-icon-btn" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button></header>
      {(modal.kind === "create" || modal.kind === "edit") && <form className="gr-modal-form" onSubmit={saveGoal}><label>Goal title *<input required autoFocus value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Improve API response time by 30%" /></label><label>Description<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Describe the expected outcome and context..." /></label>{modal.kind === "create" ? <div className="gr-form-row"><GoalOptionSelect label="Employee" emptyMessage={optionsState === "loading" ? "Loading options…" : optionsState === "error" ? "Could not load options. Refresh to retry." : "No employees available for this organization."} value={form.employeeId} options={employees.map(person => ({ value: person.id, label: person.name }))} onChange={id => { const person = employeeFor(id); setForm({ ...form, employeeId: person.id, department: person.department }); }} /><GoalOptionSelect label="Department" emptyMessage={optionsState === "loading" ? "Loading options…" : optionsState === "error" ? "Could not load options. Refresh to retry." : "No departments available for this organization."} value={form.department} options={[...new Set([...employees.map(person => person.department), form.department].filter(Boolean))].map(name => ({ value: name, label: name }))} onChange={name => setForm({ ...form, department: name })} /></div> : <div className="gr-form-row"><label>Employee<select value={form.employeeId} onChange={(event) => { const person = employeeFor(event.target.value); setForm({ ...form, employeeId: person.id, department: person.department }); }}>{employees.map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}</select></label><label>Department<select value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>{[...new Set([...employees.map((person) => person.department), form.department].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}</select></label></div>}<div className="gr-form-row"><label>Goal type<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option>Individual</option><option>Team</option></select></label><label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option>Performance</option><option>Growth</option><option>Development</option><option>Business</option></select></label></div><div className="gr-form-row"><label>Progress percentage<input type="number" min="0" max="100" step="1" value={form.progress} onChange={(event) => setForm({ ...form, progress: Math.min(100, Math.max(0, Number(event.target.value) || 0)) })} /></label><label>Status<select value={form.statusOverride || "Auto"} onChange={(event) => setForm({ ...form, statusOverride: event.target.value === "Auto" ? null : event.target.value })}><option>Auto</option><option>On Track</option><option>At Risk</option></select></label></div><div className="gr-form-row"><label>Due date<input type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label><label>Target value / outcome<input value={form.target} onChange={(event) => setForm({ ...form, target: event.target.value })} placeholder="e.g. Reduce response time to 560ms" /></label></div><footer><button type="button" className="gr-button subtle" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="gr-button primary">{modal.kind === "edit" ? "Save Changes" : "Create Goal"}</button></footer></form>}
      {selectedGoal && modal.kind === "details" && <div className="gr-details"><div className="gr-details-title"><div><h3>{selectedGoal.title}</h3><p>{selectedGoal.description}</p></div><Status value={computedStatus(selectedGoal)} /></div><div className="gr-details-meta"><span>Owner<b>{employeeFor(selectedGoal.employeeId).name}</b></span><span>Department<b>{selectedGoal.department}</b></span><span>Due date<b>{formatDate(selectedGoal.dueDate)}</b></span></div><div className="gr-my-progress"><div><span>Overall progress</span><b>{selectedGoal.progress}%</b></div><div className="gr-progress-track"><i style={{ width: `${selectedGoal.progress}%` }} /></div></div><h4>Key Results</h4>{selectedGoal.keyResults.map((result) => <div className="gr-key-result" key={result.id}><span className={result.done ? "checked" : ""}>{result.done && <Check size={13} />}</span>{result.title}<small>{result.done ? "Completed" : "In Progress"}</small></div>)}<h4>Recent updates</h4>{selectedGoal.updates.map((update) => <div className="gr-update-line" key={update.id}><i /><div><b>{formatDate(update.date)}</b><p>{update.text}</p></div></div>)}<h4>Comments</h4>{selectedGoal.comments.map((comment) => <p className="gr-comment" key={comment.id}><b>{comment.author}</b> {comment.text}</p>)}<form className="gr-comment-form" onSubmit={(event) => { event.preventDefault(); if (!commentText.trim()) return; act("comment", { id: selectedGoal.id, text: commentText }).then((ok) => { if (ok) { setCommentText(""); notify("Comment added"); } }); }}><input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Add a comment..." /><button className="gr-button primary">Post</button></form><footer><button className="gr-button subtle" onClick={() => openCreate(selectedGoal)}>Edit Goal</button><button className="gr-button primary" onClick={() => showGoal(selectedGoal, "progress")}>Update Progress</button></footer></div>}
      {selectedGoal && modal.kind === "progress" && <form className="gr-modal-form gr-progress-form" onSubmit={(event) => { event.preventDefault(); const description = updateText.trim(); if (!description) { notify("Enter a description"); return; } act("progress", { id: selectedGoal.id, progress: Number(progressDraft), description }).then((ok) => { if (ok) { setModal(null); setUpdateText(""); notify("Progress update posted"); } }); }}><div className="gr-progress-summary"><span className="gr-avatar">{employeeFor(selectedGoal.employeeId).name.slice(0, 1)}</span><div><b>{selectedGoal.title}</b><small>{employeeFor(selectedGoal.employeeId).name} · Current progress {selectedGoal.progress}%</small></div></div><section className="gr-progress-editor"><h3>Update Completion Percentage</h3><div className="gr-progress-current">Current Progress <b>{selectedGoal.progress}%</b></div><label className="gr-progress-slider-label" htmlFor="gr-progress-slider">Completion percentage</label><input id="gr-progress-slider" className="gr-progress-slider" type="range" min="0" max="100" step="1" value={progressDraft} onChange={(event) => setProgressDraft(Number(event.target.value))} /><label className="gr-progress-number-label">Percentage<input aria-label="Completion percentage" type="number" min="0" max="100" step="1" value={progressDraft} onChange={(event) => setProgressDraft(Math.min(100, Math.max(0, Number(event.target.value) || 0)))} /><span>%</span></label><div className="gr-progress-preview"><span>Progress Preview</span><div className="gr-progress-track"><i style={{ width: `${progressDraft}%` }} /></div><b>{progressDraft}%</b></div></section><label>Progress Update Description<textarea required value={updateText} onChange={(event) => setUpdateText(event.target.value)} placeholder="Describe the progress made..." /></label><section className="gr-progress-history"><h3>Progress History</h3>{selectedGoal.progressHistory?.length ? <div className="gr-progress-history-list">{[...selectedGoal.progressHistory].reverse().map((entry) => <article key={entry.id}><div className="gr-progress-history-meta"><b>{entry.previousPercentage}% → {entry.newPercentage}%</b><time dateTime={entry.updatedAt}>{new Date(entry.updatedAt).toLocaleString()}</time></div><p>{entry.description}</p><small>Updated by {entry.updatedBy || "Super Admin"}</small></article>)}</div> : <p className="gr-progress-history-empty">No progress updates yet.</p>}</section><footer><button type="button" className="gr-button subtle" onClick={() => setModal(null)}>Cancel</button><button className="gr-button primary" disabled={!updateText.trim() || progressDraft < 0 || progressDraft > 100}>Post Update</button></footer></form>}
      {modal.kind === "select-review" && <div className="gr-details"><p>Select an employee and goal to start its self-review.</p>{reviewChoices.map(goal => <p key={goal.id}><button className="gr-button subtle" onClick={() => showGoal(goal, "review", "self")}>{employeeFor(goal.employeeId).name} · {goal.title}</button></p>)}</div>}
      {modal.kind === "view-review" && <div className="gr-details">
        {reviewDetailError ? <p role="alert">{reviewDetailError}</p> : !reviewDetail ? <p role="status">Loading review…</p> : !reviewDetail.goal.review?.selfSubmitted ? <p>No submitted self-review is available for this goal.</p> : <>
          <div className="gr-details-title"><div><h3>{reviewDetail.goal.title}</h3><p>{reviewDetail.employeeName}</p></div><Status value="Completed" /></div>
          <div className="gr-details-meta"><span>Employee<b>{reviewDetail.employeeName}</b></span><span>Target<b>{reviewDetail.goal.target || "—"}</b></span><span>Actual Result<b>{reviewDetail.goal.actual || "—"}</b></span></div>
          <h4>Employee Self-Review</h4>
          {reviewDetail.goal.review.answerDetails.filter(answer => answer.section === "self").map(answer => <div className="gr-review-answer" key={answer.id}><b>{answer.label}</b><p>{answer.answer || "No answer provided"}</p></div>)}
          {!reviewDetail.goal.review.answerDetails.some(answer => answer.section === "self") && <p>No self-review answers were recorded.</p>}
        </>}
        <footer><button className="gr-button subtle" onClick={() => setModal(null)}>Close</button></footer>
      </div>}
      {selectedGoal && modal.kind === "review" && <form className="gr-modal-form gr-review-form" onSubmit={(event) => saveReview(event, true)}><div className="gr-progress-summary"><span className="gr-avatar">{employeeFor(selectedGoal.employeeId).name.slice(0, 1)}</span><div><b>{selectedGoal.title}</b><small>{employeeFor(selectedGoal.employeeId).name} · Target: {selectedGoal.target} · Actual: {selectedGoal.actual}</small></div><Status value={computedStatus(selectedGoal)} /></div><h3>Employee Self-Review</h3>{renderReviewQuestions("self")}{isSuperAdmin && <button type="button" className="gr-button subtle" onClick={() => addReviewQuestion("self")}><Plus size={13} /> Add question</button>}{modal.section === "manager" && <><h3>Manager Review</h3>{renderReviewQuestions("manager")}{isSuperAdmin && <button type="button" className="gr-button subtle" onClick={() => addReviewQuestion("manager")}><Plus size={13} /> Add question</button>}<label>Final goal status<select value={reviewForm.finalStatus} onChange={(event) => setReviewForm({ ...reviewForm, finalStatus: event.target.value })}><option>Achieved</option><option>Partially Achieved</option><option>Not Achieved</option><option>Cancelled / Revised</option></select></label></>}<footer><button type="button" className="gr-button subtle" onClick={(event) => saveReview(event, false)}>Save Draft</button><button type="submit" className="gr-button primary">Submit Review</button></footer></form>}
      {selectedGoal && modal.kind === "delete" && <div className="gr-delete-confirm"><span className="gr-delete-icon"><Trash2 size={22} /></span><p>Delete <b>{selectedGoal.title}</b>? This action will remove the goal from this mock session.</p><footer><button className="gr-button subtle" onClick={() => setModal(null)}>Cancel</button><button className="gr-button danger-button" onClick={() => { act("goal_delete", { id: selectedGoal.id }).then((ok) => { if (ok) { setModal(null); notify("Goal deleted"); } }); }}>Delete Goal</button></footer></div>}
    </section></div>}
    {menuGoalRecord && menuPosition && createPortal(<div className="gr-action-portal" role="menu" style={{ top: menuPosition.top, left: menuPosition.left }}><button role="menuitem" onClick={() => { setMenuGoal(null); showGoal(menuGoalRecord); }}>View Details</button><button role="menuitem" onClick={() => { setMenuGoal(null); openCreate(menuGoalRecord); }}>Edit Goal</button><button role="menuitem" onClick={() => { setMenuGoal(null); showGoal(menuGoalRecord, "progress"); }}>Update Progress</button><button role="menuitem" className="danger" onClick={() => { setMenuGoal(null); setModal({ kind: "delete", id: menuGoalRecord.id }); }}>Delete Goal</button></div>, document.body)}
    {toast && <div className="gr-toast"><Check size={16} />{toast}</div>}
  </div>;
}
