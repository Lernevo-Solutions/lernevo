import React, { useState } from "react";
import {
  Search,
  Plus,
  Building2,
  Eye,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowLeft,
  Users,
  CalendarDays,
  Wallet,
  FileText,
  Brain,
  Target,
  BriefcaseBusiness,
  UserRoundPlus,
  UserRoundMinus,
  ChartNoAxesCombined,
  Settings,
} from "lucide-react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useOrganizations, useAssignments } from "./Orgstore";
import "./Organizations.css";

const STATUS_OPTIONS = ["All", "Active", "Inactive"];

// Keep the organization workspace aligned with every entry in Sidebar's HR Operations section.
const HR_MODULES = [
  { id: "scheduler", label: "Scheduler", icon: CalendarDays, columns: ["Employee", "Schedule", "Status"] },
  { id: "timesheets", label: "Timesheets", icon: CalendarDays, columns: ["Employee", "Period", "Hours"] },
  { id: "leave", label: "Leave and Permissions", icon: CalendarDays, columns: ["Employee", "Leave type", "Status"] },
  { id: "payslips", label: "Payslips", icon: Wallet, columns: ["Employee", "Pay period", "Net pay"] },
  { id: "compliance", label: "Compliance Documents", icon: FileText, columns: ["Document", "Owner", "Status"] },
  { id: "performance", label: "Performance Review", icon: Brain, columns: ["Employee", "Review cycle", "Rating"] },
  { id: "goals", label: "Goals Review", icon: Target, columns: ["Goal", "Owner", "Progress"] },
  { id: "job-portal", label: "Job Portal", icon: BriefcaseBusiness, columns: ["Position", "Department", "Status"] },
  { id: "onboarding", label: "Onboarding", icon: UserRoundPlus, columns: ["New hire", "Start date", "Stage"] },
  { id: "offboarding", label: "Offboarding", icon: UserRoundMinus, columns: ["Employee", "Last day", "Stage"] },
  { id: "reports", label: "HR Reports", icon: ChartNoAxesCombined, columns: ["Report", "Period", "Updated"] },
  { id: "settings", label: "Settings", icon: Settings, columns: ["Setting", "Value", "Status"] },
];

const SAMPLE_NAMES = ["Aarav Mehta", "Maya Patel", "Rohan Shah"];
const SAMPLE_EMPLOYEES = [
  { id: "employee-aarav", values: ["Aarav Mehta", "Engineering", "Software Engineer", "aarav.mehta@lernevo.example", "Active"] },
  { id: "employee-maya", values: ["Maya Patel", "People Operations", "HR Operations Specialist", "maya.patel@lernevo.example", "Active"] },
  { id: "employee-rahul", values: ["Rahul Sharma", "Finance", "Financial Analyst", "rahul.sharma@lernevo.example", "Active"] },
  { id: "employee-priya", values: ["Priya Nair", "Marketing", "Marketing Manager", "priya.nair@lernevo.example", "Active"] },
];
const EMPLOYEE_COLUMNS = ["Employee Name", "Department", "Designation", "Email", "Employment Status"];
const createOrganizationData = (orgName) => Object.fromEntries(HR_MODULES.map((module, index) => [
  module.id,
  [
    { id: `${index}-1`, values: [SAMPLE_NAMES[index % SAMPLE_NAMES.length], ["Standard shift", "Week 1", "Annual leave", "Nov 2026", "Employment agreement", "Q4 2026", "Improve onboarding", "Frontend Engineer", "Joining documents", "Exit checklist", "Monthly headcount", "Approval workflow"][index], ["Active", "Submitted", "Approved", "₹84,500", "Current", "4.5 / 5", "60%", "Open", "In progress", "In progress", "Dec 2026", "Enabled"][index]] },
  ],
]));

function loadOrganizationData() {
  try { return JSON.parse(localStorage.getItem("lv-organization-hr-data") || "{}"); }
  catch (error) { return {}; }
}

const EMPTY_FORM = {
  name: "",
  department: "",
  industry: "",
  country: "",
  website: "",
  status: "Active",
};

export default function Organizations() {
  const [organizations, setOrganizations] = useOrganizations();
  const [, setAssignments] = useAssignments();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [statusOpen, setStatusOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [activeOrganization, setActiveOrganization] = useState(null);
  const [activeModule, setActiveModule] = useState("employees");
  const [organizationData, setOrganizationData] = useState(loadOrganizationData);
  const [recordDraft, setRecordDraft] = useState("");
  const [employeeDraft, setEmployeeDraft] = useState({ name: "", department: "", designation: "", email: "", status: "Active" });

  // modal: { mode: "add" | "edit" | "view" | "delete", org?: original org being edited/viewed/deleted }
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const filtered = organizations.filter((org) => {
    const matchesQuery = org.name.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "All" || org.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setModal({ mode: "add" });
  };

  const openEdit = (org) => {
    setForm({ ...org });
    setModal({ mode: "edit", org });
  };

  const openView = (org) => {
    setModal({ mode: "view", org });
  };

  const openWorkspace = (org) => {
    setActiveOrganization(org);
    setActiveModule("employees");
    setOrganizationData((current) => {
      const orgData = current[org.name] || {};
      const employees = orgData.employees || [];
      const normalizedEmployees = [
        ...SAMPLE_EMPLOYEES,
        ...employees.filter((employee) => !SAMPLE_EMPLOYEES.some((sample) => sample.values[0] === employee.values?.[0]))
          .map((employee) => ({ ...employee, values: [employee.values?.[0] || "New employee", employee.values?.[1] || "People Operations", employee.values?.[2] || "Team member", employee.values?.[3] || "", employee.values?.[4] || "Active"] })),
      ];
      const next = {
        ...current,
        [org.name]: {
          ...createOrganizationData(org.name),
          ...orgData,
          employees: normalizedEmployees,
        },
      };
      try { localStorage.setItem("lv-organization-hr-data", JSON.stringify(next)); } catch (error) { /* keep the current session data */ }
      return next;
    });
  };

  const activeModuleConfig = activeModule === "employees"
    ? { id: "employees", label: "Employees", icon: Users, columns: EMPLOYEE_COLUMNS }
    : HR_MODULES.find((module) => module.id === activeModule);
  const activeRows = activeOrganization && (organizationData[activeOrganization.name]?.[activeModule] || []);
  const addWorkspaceRecord = (event) => {
    event.preventDefault();
    if (!recordDraft.trim() || !activeOrganization) return;
    const next = {
      ...organizationData,
      [activeOrganization.name]: {
        ...organizationData[activeOrganization.name],
        [activeModule]: [...(organizationData[activeOrganization.name]?.[activeModule] || []), {
          id: `${activeModule}-${Date.now()}`,
          values: activeModule === "employees"
            ? [employeeDraft.name.trim(), employeeDraft.department.trim(), employeeDraft.designation.trim(), employeeDraft.email.trim(), employeeDraft.status]
            : [recordDraft.trim(), activeModuleConfig.columns[1] === "Department" ? "People Operations" : "New record", "Active"],
        }],
      },
    };
    setOrganizationData(next);
    try { localStorage.setItem("lv-organization-hr-data", JSON.stringify(next)); } catch (error) { /* keep the current session data */ }
    setRecordDraft("");
    setEmployeeDraft({ name: "", department: "", designation: "", email: "", status: "Active" });
    setModal(null);
  };

  const openDelete = (org) => {
    setModal({ mode: "delete", org });
  };

  const closeModal = () => {
    setModal(null);
    setForm(EMPTY_FORM);
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    if (!form.name.trim() || !form.department.trim()) return;

    if (modal.mode === "add") {
      setOrganizations((prev) => [...prev, { ...form }]);
    } else if (modal.mode === "edit") {
      setOrganizations((prev) =>
        prev.map((o) => (o.name === modal.org.name ? { ...form } : o))
      );
      // keep user assignments linked if the organization is renamed
      if (modal.org.name !== form.name) {
        setAssignments((prev) =>
          prev.map((a) => (a.organization === modal.org.name ? { ...a, organization: form.name } : a))
        );
        setOrganizationData((current) => {
          if (!current[modal.org.name]) return current;
          const next = { ...current, [form.name]: current[modal.org.name] };
          delete next[modal.org.name];
          localStorage.setItem("lv-organization-hr-data", JSON.stringify(next));
          return next;
        });
      }
      if (selected === modal.org.name && modal.org.name !== form.name) {
        setSelected(form.name);
      }
    }
    closeModal();
  };

  const handleConfirmDelete = () => {
    setOrganizations((prev) => prev.filter((o) => o.name !== modal.org.name));
    if (selected === modal.org.name) setSelected(null);
    setOrganizationData((current) => {
      const next = { ...current };
      delete next[modal.org.name];
      localStorage.setItem("lv-organization-hr-data", JSON.stringify(next));
      return next;
    });
    closeModal();
  };

  const isFormMode = modal && (modal.mode === "add" || modal.mode === "edit");

  return (
    <div className={`orgs-shell ${activeOrganization ? "orgs-shell-workspace" : ""}`}>
      {!activeOrganization && <Sidebar />}
      <div className={`orgs-shell-main ${activeOrganization ? "orgs-shell-main-workspace" : ""}`}>
        {!activeOrganization && <Topbar />}
        <div className="orgs-page">
          {activeOrganization ? (
            <section className="orgs-workspace">
              <div className="orgs-workspace-topline">
                <button className="orgs-back-btn" onClick={() => setActiveOrganization(null)}><ArrowLeft size={16} /> All organizations</button>
                <span className="orgs-current-org"><Building2 size={15} /> {activeOrganization.name}</span>
              </div>
              <div className="orgs-workspace-heading">
                <div className="orgs-icon-box"><Building2 /></div>
                <div><div className="orgs-title">{activeOrganization.name}</div><div className="orgs-subtitle">Organization HR Operations workspace</div></div>
              </div>
              <div className="orgs-workspace-layout">
                <nav className="orgs-module-nav" aria-label="HR Operations modules">
                  <div className="orgs-nav-label">HR OPERATIONS</div>
                  {[{ id: "employees", label: "Employees", icon: Users }, ...HR_MODULES].map((module) => {
                    const Icon = module.icon;
                    return <button key={module.id} className={`orgs-module-link ${activeModule === module.id ? "is-active" : ""}`} onClick={() => setActiveModule(module.id)}><Icon size={16} /><span>{module.label}</span></button>;
                  })}
                </nav>
                <div className="orgs-module-content">
                  <div className="orgs-module-header"><div><h2>{activeModuleConfig.label}</h2><p>Sample records for {activeOrganization.name}</p></div><button className="orgs-add-btn" onClick={() => setModal({ mode: "record" })}><Plus size={16} /> Add {activeModuleConfig.label === "Employees" ? "Employee" : "Record"}</button></div>
                  <div className="orgs-module-stats"><article><span>{activeRows?.length || 0}</span><small>{activeModuleConfig.label}</small></article><article><span>{activeOrganization.status}</span><small>Organization status</small></article><article><span>Sample data</span><small>Workspace source</small></article></div>
                  <div className="orgs-table-wrap"><table className="orgs-table orgs-data-table"><thead><tr>{activeModuleConfig.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{activeRows?.length ? activeRows.map((row) => <tr key={row.id}>{activeModuleConfig.columns.map((column, index) => <td key={column}>{row.values[index] || "—"}</td>)}</tr>) : <tr><td colSpan={activeModuleConfig.columns.length} className="orgs-empty-row">No records yet. Add one to this organization’s workspace.</td></tr>}</tbody></table></div>
                </div>
              </div>
            </section>
          ) : <>
          <div className="orgs-header">
            <div className="orgs-header-left">
              <div className="orgs-icon-box">
                <Building2 />
              </div>
              <div>
                <div className="orgs-title">Organizations</div>
                <div className="orgs-subtitle">Manage organizations across the platform.</div>
              </div>
            </div>
            <button className="orgs-add-btn" onClick={openAdd}>
              <Plus size={16} />
              Add Organization
            </button>
          </div>

          <div className="orgs-toolbar">
            <div className="orgs-search">
              <Search />
              <input
                type="text"
                placeholder="Search organizations..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="orgs-status-filter">
              <span className="orgs-status-label">Status:</span>
              <div className="orgs-status-select">
                <button
                  className="orgs-status-btn"
                  onClick={() => setStatusOpen((v) => !v)}
                >
                  {statusFilter}
                  <ChevronDown size={14} />
                </button>
                {statusOpen && (
                  <div className="orgs-status-menu">
                    {STATUS_OPTIONS.map((s) => (
                      <div
                        key={s}
                        className="orgs-status-option"
                        onClick={() => {
                          setStatusFilter(s);
                          setStatusOpen(false);
                        }}
                      >
                        {s}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="orgs-table-wrap">
            <table className="orgs-table">
              <thead>
                <tr>
                  <th className="orgs-checkbox-col"></th>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Industry</th>
                  <th>Country</th>
                  <th>Website</th>
                  <th>Status</th>
                  <th className="orgs-actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="orgs-empty-row">
                      No organizations found.
                    </td>
                  </tr>
                )}
                {filtered.map((org) => (
                  <tr key={org.name}>
                    <td className="orgs-checkbox-col">
                      <button
                        className={`orgs-radio ${selected === org.name ? "orgs-radio-checked" : ""}`}
                        onClick={() =>
                          setSelected(selected === org.name ? null : org.name)
                        }
                      />
                    </td>
                    <td className="orgs-name-cell"><button className="orgs-org-open" onClick={() => openWorkspace(org)}>{org.name}</button></td>
                    <td className="orgs-dim-cell">{org.department}</td>
                    <td className="orgs-dim-cell">{org.industry}</td>
                    <td className="orgs-dim-cell">{org.country}</td>
                    <td>
                      <a
                        className="orgs-link-cell"
                        href={org.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {org.website}
                      </a>
                    </td>
                    <td>
                      <span
                        className={`orgs-status-badge ${
                          org.status === "Active" ? "orgs-status-active" : "orgs-status-inactive"
                        }`}
                      >
                        {org.status}
                      </span>
                    </td>
                    <td className="orgs-actions-col">
                      <button
                        className="orgs-icon-btn"
                        title="View"
                        onClick={(event) => { event.stopPropagation(); openView(org); }}
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        className="orgs-icon-btn"
                        title="Edit"
                        onClick={() => openEdit(org)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="orgs-icon-btn orgs-icon-btn-danger"
                        title="Delete"
                        onClick={() => openDelete(org)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="orgs-footer">
            <div className="orgs-showing">
              Showing <strong>{filtered.length === 0 ? 0 : 1}–{filtered.length}</strong> of{" "}
              <strong>{organizations.length}</strong>
            </div>
            <div className="orgs-pagination">
              <button className="orgs-page-btn" disabled>
                <ChevronLeft size={14} />
                Prev
              </button>
              <span className="orgs-page-label">Page 1 / 1</span>
              <button className="orgs-page-btn" disabled>
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
          </>}
        </div>
      </div>

      {/* Add / Edit modal */}
      {isFormMode && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">
                {modal.mode === "add" ? "Add Organization" : "Edit Organization"}
              </div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <label className="orgs-field">
                <span>Name</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => handleFormChange("name", e.target.value)}
                  placeholder="Organization name"
                  autoFocus
                />
              </label>

              <label className="orgs-field">
                <span>Department</span>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => handleFormChange("department", e.target.value)}
                  placeholder="e.g. Engineering"
                />
              </label>

              <label className="orgs-field">
                <span>Industry</span>
                <input
                  type="text"
                  value={form.industry}
                  onChange={(e) => handleFormChange("industry", e.target.value)}
                  placeholder="e.g. Technology"
                />
              </label>

              <label className="orgs-field">
                <span>Country</span>
                <input
                  type="text"
                  value={form.country}
                  onChange={(e) => handleFormChange("country", e.target.value)}
                  placeholder="e.g. United States"
                />
              </label>

              <label className="orgs-field">
                <span>Website</span>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => handleFormChange("website", e.target.value)}
                  placeholder="https://example.com"
                />
              </label>

              <label className="orgs-field">
                <span>Status</span>
                <select
                  value={form.status}
                  onChange={(e) => handleFormChange("status", e.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button
                className="orgs-btn-primary"
                onClick={handleSave}
                disabled={!form.name.trim() || !form.department.trim()}
              >
                {modal.mode === "add" ? "Add Organization" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal?.mode === "record" && (
        <div className="orgs-modal-overlay" onClick={() => setModal(null)}>
          <form className="orgs-modal" onClick={(event) => event.stopPropagation()} onSubmit={addWorkspaceRecord}>
            <div className="orgs-modal-header"><div className="orgs-modal-title">Add to {activeModuleConfig.label}</div><button type="button" className="orgs-modal-close" onClick={() => setModal(null)}><X size={18} /></button></div>
            <div className="orgs-modal-body">
              {activeModule === "employees" ? <>
                <label className="orgs-field"><span>Employee Name</span><input autoFocus value={employeeDraft.name} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Full name" /></label>
                <label className="orgs-field"><span>Department</span><input value={employeeDraft.department} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, department: event.target.value }))} placeholder="Department" /></label>
                <label className="orgs-field"><span>Designation</span><input value={employeeDraft.designation} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, designation: event.target.value }))} placeholder="Job title" /></label>
                <label className="orgs-field"><span>Email</span><input type="email" value={employeeDraft.email} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, email: event.target.value }))} placeholder="name@company.com" /></label>
                <label className="orgs-field"><span>Employment Status</span><select value={employeeDraft.status} onChange={(event) => setEmployeeDraft((draft) => ({ ...draft, status: event.target.value }))}><option>Active</option><option>On leave</option><option>Inactive</option></select></label>
              </> : <label className="orgs-field"><span>{activeModuleConfig.columns[0]}</span><input autoFocus value={recordDraft} onChange={(event) => setRecordDraft(event.target.value)} placeholder={`Enter ${activeModuleConfig.columns[0].toLowerCase()}`} /></label>}
            </div>
            <div className="orgs-modal-footer"><button type="button" className="orgs-btn-secondary" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="orgs-btn-primary" disabled={activeModule === "employees" ? !employeeDraft.name.trim() || !employeeDraft.department.trim() : !recordDraft.trim()}>Add {activeModule === "employees" ? "employee" : "record"}</button></div>
          </form>
        </div>
      )}

      {/* View modal */}
      {modal && modal.mode === "view" && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">Organization Details</div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <div className="orgs-view-row">
                <span className="orgs-view-label">Name</span>
                <span className="orgs-view-value">{modal.org.name}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Department</span>
                <span className="orgs-view-value">{modal.org.department}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Industry</span>
                <span className="orgs-view-value">{modal.org.industry}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Country</span>
                <span className="orgs-view-value">{modal.org.country}</span>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Website</span>
                <a
                  className="orgs-view-value orgs-link-cell"
                  href={modal.org.website}
                  target="_blank"
                  rel="noreferrer"
                >
                  {modal.org.website}
                </a>
              </div>
              <div className="orgs-view-row">
                <span className="orgs-view-label">Status</span>
                <span
                  className={`orgs-status-badge ${
                    modal.org.status === "Active" ? "orgs-status-active" : "orgs-status-inactive"
                  }`}
                >
                  {modal.org.status}
                </span>
              </div>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Close
              </button>
              <button
                className="orgs-btn-primary"
                onClick={() => openEdit(modal.org)}
              >
                Edit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {modal && modal.mode === "delete" && (
        <div className="orgs-modal-overlay" onClick={closeModal}>
          <div className="orgs-modal orgs-modal-small" onClick={(e) => e.stopPropagation()}>
            <div className="orgs-modal-header">
              <div className="orgs-modal-title">Delete Organization</div>
              <button className="orgs-modal-close" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <div className="orgs-modal-body">
              <p className="orgs-confirm-text">
                Are you sure you want to delete <strong>{modal.org.name}</strong>? This
                action cannot be undone.
              </p>
            </div>

            <div className="orgs-modal-footer">
              <button className="orgs-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button className="orgs-btn-danger" onClick={handleConfirmDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
