import React, { useMemo, useState } from "react";
import {
  Search, Plus, X, Check, ChevronDown, ArrowRight, ArrowLeft, BookOpen, Clock,
  MoreVertical, GraduationCap, Upload, GripVertical, Eye, Trash2, FileText,
  Users, CheckCircle2, Calendar, Trophy, Image as ImageIcon, ShieldCheck, Code2, MessagesSquare, Lock,
} from "lucide-react";
import { THUMBS } from "./courseImages";
import "./CoursesPage.css";

/* ---------- mock data (replace with your API) ---------- */
const CATEGORIES = ["HR & People", "Technology", "Safety & Compliance", "Soft Skills", "Security"];

const SEED_COURSES = [
  { id: "C-1001", thumb: THUMBS.onboarding, title: "Employee Onboarding Program", desc: "Welcome and get started with Lernevo", status: "Published", modules: 5, mins: 45, tone: "blue", icon: Users, category: "HR & People", assigned: 250, completed: 180, from: "Dec 10, 2026", until: "Ongoing", pass: 70, objectives: ["Understand company policies", "Learn workplace safety guidelines", "Get familiar with Lernevo tools"] },
  { id: "C-1002", thumb: THUMBS.python, title: "Python Fundamentals", desc: "Learn the basics of Python programming", status: "Draft", modules: 4, mins: 60, tone: "amber", icon: Code2, category: "Technology", assigned: 0, completed: 0, from: "Not set", until: "Ongoing", pass: 70, objectives: ["Write basic Python programs"] },
  { id: "C-1003", thumb: THUMBS.safety, title: "Workplace Safety", desc: "Stay safe at work with proper guidelines", status: "Published", modules: 4, mins: 60, tone: "indigo", icon: ShieldCheck, category: "Safety & Compliance", assigned: 120, completed: 96, from: "Nov 02, 2026", until: "Ongoing", pass: 80, objectives: ["Follow safety guidelines"] },
  { id: "C-1004", thumb: THUMBS.communication, title: "Communication Skills", desc: "Build effective communication skills", status: "Published", modules: 4, mins: 30, tone: "teal", icon: MessagesSquare, category: "Soft Skills", assigned: 90, completed: 41, from: "Oct 15, 2026", until: "Ongoing", pass: 70, objectives: ["Communicate with clarity"] },
  { id: "C-1005", thumb: THUMBS.cyber, title: "Cyber Security Awareness", desc: "Stay safe in the digital world", status: "Draft", modules: 4, mins: 30, tone: "navy", icon: Lock, category: "Security", assigned: 0, completed: 0, from: "Not set", until: "Ongoing", pass: 75, objectives: ["Spot phishing attempts"] },
];

const CONTENT_LIBRARY = [
  { id: "k1", title: "Welcome to Lernevo", tag: "Introduction", mins: 5, cat: "HR & People" },
  { id: "k2", title: "Company Policies", tag: "Policy", mins: 8, cat: "HR & People" },
  { id: "k3", title: "Workplace Safety", tag: "Safety", mins: 7, cat: "Safety & Compliance" },
  { id: "k4", title: "Cyber Security Awareness", tag: "Security", mins: 10, cat: "Security" },
];

const STEPS = ["Course Details", "Add Content", "Course Structure", "Completion Settings", "Review & Publish"];
const EMPTY_FORM = {
  name: "", category: "", description: "", objectives: [""],
  content: [], modules: [], pass: 70, from: "", until: "", certificate: true,
};

/* ---------- small pieces ---------- */
const Stepper = ({ step }) => (
  <ol className="crs-stepper">
    {STEPS.map((label, i) => {
      const n = i + 1;
      const state = n < step ? "done" : n === step ? "active" : "todo";
      return (
        <li key={label} className={`crs-step crs-step--${state}`}>
          <span className="crs-step__dot">{state === "done" ? <Check size={12} strokeWidth={3} /> : n}</span>
          <span className="crs-step__label">{label}</span>
        </li>
      );
    })}
  </ol>
);

const Thumb = ({ src, tone, icon: Icon, className = "" }) => (
  <div className={`crs-thumb crs-thumb--${tone} ${className}`}>
    {src ? <img src={src} alt="" /> : <Icon size={40} strokeWidth={1.6} />}
  </div>
);

const StatusPill = ({ status }) => (
  <span className={`crs-pill crs-pill--${status.toLowerCase()}`}>
    <i /> {status}
  </span>
);

/* ---------- Create Course wizard ---------- */
function CreateCourseModal({ onClose, onPublish }) {
  const [step, setStep] = useState(1);
  const [f, setF] = useState(EMPTY_FORM);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All Categories");
  const [shut, setShut] = useState({});
  const set = (patch) => setF((p) => ({ ...p, ...patch }));

  const canNext =
    (step === 1 && f.name.trim() && f.category) ||
    (step === 2 && f.content.length > 0) ||
    step >= 3;

  const library = useMemo(
    () => CONTENT_LIBRARY.filter((c) =>
      c.title.toLowerCase().includes(q.toLowerCase()) && (cat === "All Categories" || c.cat === cat)),
    [q, cat]
  );

  const toggleContent = (id) =>
    set({ content: f.content.includes(id) ? f.content.filter((x) => x !== id) : [...f.content, id] });

  const next = () => {
    if (step === 2 && f.modules.length === 0) {
      // seed the structure from the selected content
      set({ modules: [{ id: 1, title: "Getting Started", items: f.content }] });
    }
    if (step === 5) return finish();
    setStep(step + 1);
  };

  const finish = () => {
    const picked = CONTENT_LIBRARY.filter((c) => f.content.includes(c.id));
    onPublish({
      id: `C-${1000 + Math.floor(Math.random() * 9000)}`,
      title: f.name, desc: f.description || "No description yet", status: "Published",
      modules: f.modules.length, mins: picked.reduce((s, c) => s + c.mins, 0),
      tone: "blue", icon: GraduationCap, category: f.category, assigned: 0, completed: 0,
      from: f.from || "Today", until: f.until || "Ongoing", pass: f.pass,
      objectives: f.objectives.filter(Boolean),
    });
  };

  const addModule = () =>
    set({ modules: [...f.modules, { id: Date.now(), title: `Module ${f.modules.length + 1}`, items: [] }] });
  const removeItem = (mid, iid) =>
    set({ modules: f.modules.map((m) => (m.id === mid ? { ...m, items: m.items.filter((x) => x !== iid) } : m)) });
  const renameModule = (mid, title) =>
    set({ modules: f.modules.map((m) => (m.id === mid ? { ...m, title } : m)) });

  const titleOf = (id) => CONTENT_LIBRARY.find((c) => c.id === id)?.title;

  return (
    <div className="crs-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="crs-modal" role="dialog" aria-modal="true" aria-label="Create Course">
        <header className="crs-modal__head">
          <h2><GraduationCap size={22} /> Create Course</h2>
          <button className="crs-icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        <Stepper step={step} />

        <div className="crs-modal__body">
          {step === 1 && (
            <>
              <h3>Course Details</h3>
              <div className="crs-grid2">
                <label className="crs-field">
                  <span>Course Name <b>*</b></span>
                  <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Employee Onboarding Program" />
                </label>
                <label className="crs-field">
                  <span>Category <b>*</b></span>
                  <select value={f.category} onChange={(e) => set({ category: e.target.value })}>
                    <option value="">Select category</option>
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="crs-field">
                  <span>Description</span>
                  <textarea rows={4} maxLength={500} value={f.description}
                    onChange={(e) => set({ description: e.target.value })}
                    placeholder="What will learners get from this course?" />
                  <small>{f.description.length}/500</small>
                </label>
                <div className="crs-field">
                  <span>Thumbnail</span>
                  <Thumb src={THUMBS.onboarding} tone="blue" icon={ImageIcon} className="crs-thumb--wide" />
                  <button className="crs-btn crs-btn--ghost crs-btn--block" type="button"><Upload size={14} /> Change Image</button>
                </div>
              </div>

              <div className="crs-field">
                <span>Learning Objectives</span>
                {f.objectives.map((o, i) => (
                  <div className="crs-obj" key={i}>
                    <Check size={14} />
                    <input value={o} placeholder="Add an objective"
                      onChange={(e) => set({ objectives: f.objectives.map((x, j) => (j === i ? e.target.value : x)) })} />
                  </div>
                ))}
                <button type="button" className="crs-link" onClick={() => set({ objectives: [...f.objectives, ""] })}>
                  <Plus size={14} /> Add objective
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3>Add Content</h3>
              <p className="crs-muted">Select published contents from Content Studio to include in this course.</p>
              <div className="crs-toolbar">
                <div className="crs-search"><Search size={16} />
                  <input placeholder="Search content..." value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <select className="crs-select" value={cat} onChange={(e) => setCat(e.target.value)}>
                  <option>All Categories</option>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <ul className="crs-list">
                {library.map((c) => (
                  <li key={c.id} className={f.content.includes(c.id) ? "is-on" : ""}>
                    <input type="checkbox" checked={f.content.includes(c.id)} onChange={() => toggleContent(c.id)} aria-label={`Select ${c.title}`} />
                    <span className="crs-file"><FileText size={18} /></span>
                    <strong>{c.title}</strong>
                    <span className={`crs-tag crs-tag--${c.tag.toLowerCase()}`}>{c.tag}</span>
                    <span className="crs-meta"><Clock size={13} /> {c.mins} min</span>
                    <button className="crs-btn crs-btn--ghost crs-btn--sm" type="button"><Eye size={12} /> Preview</button>
                  </li>
                ))}
                {library.length === 0 && <li className="crs-empty">No content matches your search.</li>}
              </ul>
            </>
          )}

          {step === 3 && (
            <>
              <div className="crs-row-between">
                <div>
                  <h3>Course Structure</h3>
                  <p className="crs-muted">Arrange your modules and content in the desired order.</p>
                </div>
                <button className="crs-btn crs-btn--soft" type="button" onClick={addModule}><Plus size={14} /> Add Module</button>
              </div>
              {f.modules.map((m, idx) => (
                <section className="crs-module" key={m.id}>
                  <div className="crs-module__head">
                    <GripVertical size={16} />
                    <input value={`Module ${idx + 1}: ${m.title.replace(/^Module \d+:? ?/, "")}`}
                      onChange={(e) => renameModule(m.id, e.target.value.replace(/^Module \d+:\s?/, ""))} />
                    <span className="crs-muted">{m.items.length} {m.items.length === 1 ? "Content" : "Contents"}</span>
                    <button className="crs-icon-btn" aria-label="Toggle module" onClick={() => setShut({ ...shut, [m.id]: !shut[m.id] })}>
                      <ChevronDown size={16} style={{ transform: shut[m.id] ? "none" : "rotate(180deg)" }} />
                    </button>
                  </div>
                  {!shut[m.id] && m.items.map((iid) => (
                    <div className="crs-module__item" key={iid}>
                      <span className="crs-file crs-file--sm"><FileText size={14} /></span>
                      <span>{titleOf(iid)}</span>
                      <button className="crs-icon-btn" aria-label="Preview"><Eye size={15} /></button>
                      <button className="crs-icon-btn" aria-label="Remove" onClick={() => removeItem(m.id, iid)}><Trash2 size={15} /></button>
                    </div>
                  ))}
                </section>
              ))}
            </>
          )}

          {step === 4 && (
            <>
              <h3>Completion Settings</h3>
              <div className="crs-grid2">
                <label className="crs-field"><span>Passing Score (%)</span>
                  <input type="number" min={0} max={100} value={f.pass} onChange={(e) => set({ pass: +e.target.value })} /></label>
                <label className="crs-field"><span>Available From</span>
                  <input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
                <label className="crs-field"><span>Available Until</span>
                  <input type="date" value={f.until} onChange={(e) => set({ until: e.target.value })} /></label>
                <label className="crs-switch">
                  <input type="checkbox" checked={f.certificate} onChange={(e) => set({ certificate: e.target.checked })} />
                  <i /> Issue a certificate on completion
                </label>
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <h3>Review &amp; Publish</h3>
              <dl className="crs-review">
                <div><dt>Course</dt><dd>{f.name}</dd></div>
                <div><dt>Category</dt><dd>{f.category}</dd></div>
                <div><dt>Modules</dt><dd>{f.modules.length}</dd></div>
                <div><dt>Contents</dt><dd>{f.content.length}</dd></div>
                <div><dt>Passing score</dt><dd>{f.pass}%</dd></div>
                <div><dt>Certificate</dt><dd>{f.certificate ? "Yes" : "No"}</dd></div>
              </dl>
            </>
          )}
        </div>

        <footer className="crs-modal__foot">
          {step === 1
            ? <button className="crs-btn crs-btn--ghost" onClick={onClose}>Cancel</button>
            : <button className="crs-btn crs-btn--ghost" onClick={() => setStep(step - 1)}>Back</button>}
          <button className="crs-btn crs-btn--primary" disabled={!canNext} onClick={next}>
            {step === 5 ? "Publish Course" : `Next: ${STEPS[step]}`} <ArrowRight size={15} />
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ---------- Course details ---------- */
const TABS = ["Overview", "Content", "Assignments", "Learner Progress", "Certificates", "Analytics"];

function CourseDetails({ course, onBack }) {
  const [tab, setTab] = useState("Overview");
  const stats = [
    { icon: BookOpen, v: course.modules, l: "Modules", t: "blue" },
    { icon: Users, v: course.assigned, l: "Assigned", t: "indigo" },
    { icon: CheckCircle2, v: course.completed, l: "Completed", t: "green" },
    { icon: Clock, v: `${course.mins} mins`, l: "Est. Duration", t: "amber" },
  ];
  return (
    <div className="crs-details">
      <div className="crs-row-between crs-details__bar">
        <button className="crs-link" onClick={onBack}><ArrowLeft size={15} /> Back to Courses</button>
        <button className="crs-btn crs-btn--ghost">Actions <ChevronDown size={14} /></button>
      </div>

      <div className="crs-head">
        <Thumb src={THUMBS.hero} tone={course.tone} icon={course.icon} className="crs-thumb--hero" />
        <div className="crs-head__text">
          <h1>{course.title} <StatusPill status={course.status} /></h1>
          <p className="crs-muted">{course.desc}. Learn about our culture, policies and tools.</p>
        </div>
        {stats.map(({ icon: I, v, l, t }) => (
          <div key={l} className={`crs-stat crs-stat--${t}`}>
            <I size={22} /><div><strong>{v}</strong><span>{l}</span></div>
          </div>
        ))}
      </div>

      <nav className="crs-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "is-active" : ""} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>

      {tab === "Overview" ? (
        <div className="crs-overview">
          <div className="crs-panel">
            <h4>Course Description</h4>
            <p className="crs-muted">{course.desc}. Learn about our culture, policies and tools.</p>
            <h4>Learning Objectives</h4>
            <ul className="crs-checks">
              {course.objectives.map((o) => <li key={o}><CheckCircle2 size={16} /> {o}</li>)}
            </ul>
          </div>
          <aside className="crs-panel">
            <h4>Course Settings</h4>
            <dl className="crs-settings">
              <div><Calendar size={18} /><dt>Available From</dt><dd>{course.from}</dd></div>
              <div><Calendar size={18} /><dt>Available Until</dt><dd>{course.until}</dd></div>
              <div><Trophy size={18} /><dt>Passing Score</dt><dd>{course.pass}%</dd></div>
            </dl>
          </aside>
        </div>
      ) : (
        <div className="crs-panel crs-empty">{tab} will appear here.</div>
      )}
    </div>
  );
}

/* ---------- Page ---------- */
export default function CoursesPage() {
  const [courses, setCourses] = useState(SEED_COURSES);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All Status");
  const [category, setCategory] = useState("All Categories");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const filtered = courses.filter((c) =>
    (c.title + c.id).toLowerCase().includes(query.toLowerCase()) &&
    (status === "All Status" || c.status === status) &&
    (category === "All Categories" || c.category === category));

  const open = courses.find((c) => c.id === openId);
  if (open) return <div className="crs-page"><CourseDetails course={open} onBack={() => setOpenId(null)} /></div>;

  return (
    <div className="crs-page">
      <header className="crs-top">
        <div className="crs-top__title">
          <span className="crs-top__icon"><GraduationCap size={26} /></span>
          <div>
            <h1>Courses</h1>
            <p className="crs-muted">Create and manage structured learning programs</p>
          </div>
        </div>
        <div className="crs-top__actions">
          <button className="crs-btn crs-btn--primary" onClick={() => setCreating(true)}><Plus size={16} /> Create Course</button>
        </div>
      </header>

      <div className="crs-toolbar">
        <div className="crs-search crs-search--lg"><Search size={16} />
          <input placeholder="Search by Course ID or Name..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="crs-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option>All Status</option><option>Published</option><option>Draft</option>
        </select>
        <select className="crs-select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option>All Categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="crs-select crs-select--date"><Calendar size={14} /><select><option>Last 6 Months</option><option>Last 12 Months</option><option>All time</option></select></label>
      </div>

      <div className="crs-cards">
        {filtered.map((c) => (
          <article className="crs-card" key={c.id}>
            <div className="crs-card__media">
              <Thumb src={c.thumb} tone={c.tone} icon={c.icon} />
              <StatusPill status={c.status} />
            </div>
            <h3>{c.title}</h3>
            <p>{c.desc}</p>
            <div className="crs-card__meta">
              <span><BookOpen size={13} /> {c.modules} Modules</span>
              <span><Clock size={13} /> {c.mins} mins</span>
            </div>
            <div className="crs-card__foot">
              <button className="crs-btn crs-btn--ghost crs-btn--grow" onClick={() => setOpenId(c.id)}>View Details</button>
              <button className="crs-btn crs-btn--ghost crs-btn--square" aria-label="More actions"><MoreVertical size={15} /></button>
            </div>
          </article>
        ))}
        {filtered.length === 0 && <div className="crs-empty crs-panel">No courses found. Try a different search or create a new course.</div>}
      </div>

      {creating && (
        <CreateCourseModal
          onClose={() => setCreating(false)}
          onPublish={(course) => { setCourses([course, ...courses]); setCreating(false); }}
        />
      )}
    </div>
  );
}