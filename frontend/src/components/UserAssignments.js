// UserAssignments.js
// User Assignments page: assign users to organizations / job codes with
// start dates. Separate from the Users master list.

import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  UserCog,
  Search,
  Download,
  Upload,
  Plus,
  Eye,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldCheck,
} from "lucide-react";

import "./UserAssignments.css";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import api from "../api";
import RolesStart from "./RolesStart";
const PAGE_SIZE = 10;
const EMPTY_OPTIONS = { users: [], jobCodes: [], statuses: [] };

const errorText = (err) =>
  err.response?.data?.error || err.response?.data?.detail || "Could not reach the server. Please try again.";

// Excel date cells come as serial numbers
function excelDate(value) {
  if (typeof value !== "number") return String(value || "").trim();
  const d = XLSX.SSF.parse_date_code(value);
  return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
}

/* ============================== EXCEL HELPERS ============================== */

function readExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

function mapRow(row, keyMap) {
  const normalize = (s) => String(s).trim().toLowerCase().replace(/\s+/g, "");
  const rowKeysNormalized = {};
  Object.keys(row).forEach((k) => {
    rowKeysNormalized[normalize(k)] = row[k];
  });
  const result = {};
  Object.entries(keyMap).forEach(([internalKey, possibleHeaders]) => {
    const match = possibleHeaders.map(normalize).find((h) => h in rowKeysNormalized);
    result[internalKey] = match !== undefined ? rowKeysNormalized[match] : "";
  });
  return result;
}

function uniqueValues(rows, key) {
  return Array.from(new Set(rows.map((r) => r[key]).filter(Boolean)));
}

function initials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/* ============================== SMALL BITS ============================== */

function StatusBadge({ status }) {
  const cls =
    status === "Active" ? "badge badge-success" :
    status === "Pending" ? "badge badge-warning" :
    status === "Inactive" ? "badge badge-muted" : "badge badge-neutral";
  return <span className={cls}>{status || "—"}</span>;
}

function Dash({ value }) {
  return value ? <span>{value}</span> : <span className="muted">—</span>;
}

function Filter({ label, value, onChange, options }) {
  return (
    <div className="admin-filter">
      <span>{label}:</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option>All</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  );
}

function Footer({ countLabel, page, totalPages, onPrev, onNext }) {
  return (
    <div className="admin-footer">
      <span>{countLabel}</span>
      <div className="pagination">
        <button onClick={onPrev} disabled={page <= 1}><ChevronLeft size={13} /> Prev</button>
        <span className="page-label">Page {page} / {totalPages}</span>
        <button onClick={onNext} disabled={page >= totalPages}>Next <ChevronRight size={13} /></button>
      </div>
    </div>
  );
}

/* ============================== ASSIGN MODAL ============================== */

function AssignModal({ initial, options, organizationFilter, onClose, onSave }) {
  const [form, setForm] = useState(
    initial || { userId: "", jobCodeId: "", startDate: "", status: "Active" }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [userSearch, setUserSearch] = useState(initial ? `${initial.userName} (${initial.email})` : "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [jobOptions, setJobOptions] = useState([]);
  const [jobOrganization, setJobOrganization] = useState("");
  const [jobLoading, setJobLoading] = useState(false);
  const [jobError, setJobError] = useState("");

  const update = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setError(""); };

  const users = options.users.filter((u) => !organizationFilter || u.organization === organizationFilter);
  // keep the current user listed when editing, even if now inactive
  if (initial && !users.some((u) => u.id === initial.userId)) {
    users.push({ id: initial.userId, name: initial.userName, email: initial.email, organization: initial.organization });
  }
  const selected = users.find((u) => u.id === form.userId);
  const query = userSearch.trim().toLowerCase();
  const matches = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(query));

  useEffect(() => {
    let cancelled = false;
    setJobOptions([]);
    setJobOrganization("");
    setJobError("");
    if (!form.userId) {
      setJobLoading(false);
      return () => { cancelled = true; };
    }
    setJobLoading(true);
    const params = { userId: form.userId };
    if (initial?.userId === form.userId) params.assignmentId = initial.id;
    api.get("/user-assignments/job-codes/", { params })
      .then(({ data }) => {
        if (cancelled) return;
        setJobOptions(data.jobCodes);
        setJobOrganization(data.organization);
        const preferred = initial?.userId === form.userId && data.jobCodes.some((j) => j.id === initial.jobCodeId)
          ? initial.jobCodeId : data.preferredJobCodeId;
        setForm((f) => ({ ...f, jobCodeId: preferred ? String(preferred) : "" }));
      })
      .catch((err) => { if (!cancelled) setJobError(errorText(err)); })
      .finally(() => { if (!cancelled) setJobLoading(false); });
    return () => { cancelled = true; };
  }, [form.userId, initial]);

  const selectUser = (user) => {
    setForm((f) => ({ ...f, userId: user.id, jobCodeId: "" }));
    setUserSearch(`${user.name} (${user.email})`);
    setSearchOpen(false);
    setError("");
  };

  const submit = async () => {
    if (!form.userId) return setError("Select a user");
    if (!form.jobCodeId || jobLoading || jobError) return setError("Select a job code");
    setSaving(true);
    try {
      await onSave({ userId: form.userId, jobCodeId: form.jobCodeId, startDate: form.startDate, status: form.status });
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" onClick={onClose}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-header">
          <h2>{initial ? "Edit Assignment" : "Assign User"}</h2>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="admin-modal-body">
          <div className="ua-user-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false); }}>
            <label htmlFor="ua-user-search">User</label>
            <input id="ua-user-search" value={userSearch} placeholder="Search by name or email" autoComplete="off"
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setUserSearch(e.target.value);
                setForm((f) => ({ ...f, userId: "", jobCodeId: "" }));
                setSearchOpen(true);
                setError("");
              }} />
            {searchOpen && <div className="ua-user-results">
              {matches.length ? matches.map((u) => <button type="button" key={u.id} onClick={() => selectUser(u)}>{u.name} ({u.email})</button>) : <span>No matching users</span>}
            </div>}
          </div>
          <label>
            Organization
            <input value={jobOrganization} readOnly placeholder="Filled from the user" />
          </label>
          <label>
            Job Code
            <select value={form.jobCodeId} disabled={!selected || jobLoading || !!jobError} onChange={(e) => update("jobCodeId", e.target.value)}>
              <option value="">{jobLoading ? "Loading job codes..." : "Select job code"}</option>
              {jobOptions.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
            </select>
          </label>
          {jobError && <div className="import-error" role="alert">{jobError}</div>}
          {selected && !jobLoading && !jobError && !jobOptions.length && <div>No active job codes for this organization.</div>}

          <label>
            Start Date
            <input type="date" value={form.startDate} onChange={(e) => update("startDate", e.target.value)} />
          </label>

          <label>
            Status
            <select value={form.status} onChange={(e) => update("status", e.target.value)}>
              {options.statuses.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          {error && <div className="import-error">{error}</div>}
        </div>

        <div className="admin-modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={saving}>
            {saving ? "Saving..." : initial ? "Save Changes" : "Assign"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================== USER ASSIGNMENTS PAGE ============================== */

export default function UserAssignments({ organizationFilter = "", embedded = false, onAssignmentsChange } = {}) {
  const [access, setAccess] = useState([]);
  const hasPermission = (key) => access.includes(key); // server sonnadhu mattum
  const [assignments, setAssignments] = useState([]);
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState(null);
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("All");
  const [jobFilter, setJobFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [importError, setImportError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeSection, setActiveSection] = useState("assignments");
  const fileInputRef = useRef(null);

  async function loadData() {
    try {
      const { data: opts } = await api.get("/user-accounts/options/");
      setOptions(opts);
      setAccess(opts.access);
      if (opts.access.includes("user_assignments.view")) {
        const { data } = await api.get("/user-assignments/");
        setAssignments(data);
        onAssignmentsChange?.(data);
      }
    } catch (err) {
      setImportError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const scopedAssignments = useMemo(() => organizationFilter ? assignments.filter((a) => a.organization === organizationFilter) : assignments, [assignments, organizationFilter]);
  const orgs = useMemo(() => uniqueValues(scopedAssignments, "organization"), [scopedAssignments]);
  const jobs = useMemo(() => uniqueValues(scopedAssignments, "jobCode"), [scopedAssignments]);
  const statuses = useMemo(() => uniqueValues(scopedAssignments, "status"), [scopedAssignments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedAssignments.filter((a) => {
      const matchesSearch =
        !q ||
        a.userName?.toLowerCase().includes(q) ||
        a.email?.toLowerCase().includes(q);
      const matchesOrg = orgFilter === "All" || a.organization === orgFilter;
      const matchesJob = jobFilter === "All" || a.jobCode === jobFilter;
      const matchesStatus = statusFilter === "All" || a.status === statusFilter;
      return matchesSearch && matchesOrg && matchesJob && matchesStatus;
    });
  }, [scopedAssignments, search, orgFilter, jobFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function handleImport(e) {
    if (!hasPermission("user_assignments.import")) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError("");
    try {
      const rows = await readExcelFile(file);
      const mapped = rows.map((r) => {
        const m = mapRow(r, {
          email: ["Email"],
          organization: ["Organization", "Org"],
          jobCode: ["Job Code", "JobCode"],
          startDate: ["Start Date", "StartDate"],
          endDate: ["End Date", "EndDate"],
          status: ["Status"],
        });
        return {
          ...m,
          organization: organizationFilter || m.organization,
          startDate: excelDate(m.startDate),
          endDate: excelDate(m.endDate),
        };
      });
      const { data } = await api.post("/user-assignments/import/", { rows: mapped });
      await loadData();
      if (data.errors.length) {
        setImportError(`Added ${data.created}, updated ${data.updated}, failed ${data.errors.length}. ${data.errors.slice(0, 5).join(" | ")}`);
      }
      setPage(1);
    } catch (err) {
      setImportError(err.response ? errorText(err) : "Couldn't import that file. Please check the file and your connection.");
    } finally {
      e.target.value = "";
    }
  }

  function exportCsv() {
    if (!hasPermission("user_assignments.export")) return;
    const headers = ["User Name", "Email", "Organization", "Job Code", "Start Date", "End Date", "Status"];
    const lines = [headers.join(",")].concat(
      filtered.map((a) =>
        [a.userName, a.email, a.organization, a.jobCode, a.startDate, a.endDate, a.status]
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "user-assignments.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSave(form) {
    if (editing ? !hasPermission("user_assignments.update") : !hasPermission("user_assignments.create")) return;
    if (editing) await api.put(`/user-assignments/${editing.id}/`, form);
    else await api.post("/user-assignments/", form);
    await loadData();
    setModalOpen(false);
    setEditing(null);
  }

  async function handleDelete(id) {
    if (!hasPermission("user_assignments.delete")) return;
    if (!window.confirm("Delete this assignment?")) return;
    try {
      await api.delete(`/user-assignments/${id}/`);
      await loadData();
    } catch (err) {
      setImportError(errorText(err));
    }
  }

  return (
    <div className={`ua-layout ${embedded ? "ua-embedded" : ""}`}>
      {!embedded && <Sidebar />}

      <div className="ua-main" style={{ paddingTop: embedded ? 0 : 88 }}>
        {!embedded && <Topbar />}
        {/* ===== Header ===== */}
        <div className="admin-header">
          <div className="admin-header-left">
            <div className="admin-icon-badge"><UserCog size={20} /></div>
            <div>
              <h1 className="admin-title">User Assignments</h1>
              <p className="admin-subtitle">Assign users to organizations and job codes.</p>
            </div>
          </div>
          <div className="admin-header-actions">
            {hasPermission("user_assignments.export") && <button className="btn" onClick={exportCsv}><Download size={15} /> Export</button>}
            {hasPermission("user_assignments.import") && <label className="btn">
              <Upload size={15} /> Import Excel
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} />
            </label>}
            {activeSection === "assignments" && hasPermission("user_assignments.create") && <button className="btn btn-primary" onClick={() => { setEditing(null); setModalOpen(true); }}>
              <Plus size={15} /> Assign User
            </button>}
          </div>
        </div>

        <div className="ua-section-tabs" role="tablist" aria-label="User assignment sections">
          <button type="button" role="tab" aria-selected={activeSection === "assignments"} className={activeSection === "assignments" ? "active" : ""} onClick={() => setActiveSection("assignments")}>Assign User</button>
          {hasPermission("roles.view") && <button type="button" role="tab" aria-selected={activeSection === "roles"} className={activeSection === "roles" ? "active" : ""} onClick={() => setActiveSection("roles")}><ShieldCheck size={15}/> Roles</button>}
        </div>

        {activeSection === "roles" ? <RolesStart organizationName={organizationFilter} /> : <>
        {importError && <div className="import-error">{importError}</div>}

        {/* ===== Toolbar ===== */}
        <div className="admin-toolbar">
          <div className="admin-search">
            <Search size={15} />
            <input
              placeholder="Search by user name or email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <div className="admin-filters">
            <Filter label="Org" value={orgFilter} onChange={(v) => { setOrgFilter(v); setPage(1); }} options={orgs} />
            <Filter label="Job Code" value={jobFilter} onChange={(v) => { setJobFilter(v); setPage(1); }} options={jobs} />
            <Filter label="Status" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={statuses} />
          </div>
        </div>

        {/* ===== Table ===== */}
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="col-check"><input type="checkbox" className="checkbox" /></th>
                <th>User</th>
                <th>Email</th>
                <th>Organization</th>
                <th>Job Code</th>
                <th>Start Date</th>
                <th>End Date</th>
                <th>Status</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr><td colSpan={9} className="admin-empty">{loading ? "Loading..." : !hasPermission("user_assignments.view") ? "You don’t have permission to view assignments." : "No assignments found."}</td></tr>
              ) : (
                pageRows.map((a) => (
                  <tr key={a.id}>
                    <td><input type="checkbox" className="checkbox" /></td>
                    <td>
                      <div className="name-cell">
                        <span className="avatar">{initials(a.userName)}</span>
                        {a.userName}
                      </div>
                    </td>
                    <td className="email-cell">{a.email}</td>
                    <td><Dash value={a.organization} /></td>
                    <td><Dash value={a.jobCode} /></td>
                    <td><Dash value={a.startDate} /></td>
                    <td><Dash value={a.endDate} /></td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      <div className="actions-cell">
                        <button className="icon-btn" title="View" onClick={() => setViewing(a)}><Eye size={16} /></button>
                        {hasPermission("user_assignments.update") && <button
                          className="icon-btn"
                          title="Edit"
                          onClick={() => { setEditing(a); setModalOpen(true); }}
                        >
                          <Pencil size={16} />
                        </button>}
                        {hasPermission("user_assignments.delete") && <button
                          className="icon-btn danger"
                          title="Delete"
                          onClick={() => handleDelete(a.id)}
                        >
                          <Trash2 size={16} />
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ===== Footer ===== */}
        <Footer
          countLabel={`Showing ${filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}\u2013${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length}`}
          page={page}
          totalPages={totalPages}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
        />

        {viewing && (
          <div className="admin-modal-backdrop" onClick={() => setViewing(null)}>
            <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
              <div className="admin-modal-header">
                <h2>Assignment Details</h2>
                <button className="icon-btn" onClick={() => setViewing(null)}><X size={18} /></button>
              </div>
              <div className="admin-modal-body">
                {[["User", viewing.userName], ["Email", viewing.email], ["Organization", viewing.organization],
                  ["Job Code", viewing.jobCode], ["Start Date", viewing.startDate], ["End Date", viewing.endDate],
                  ["Status", viewing.status]].map(([l, v]) => (
                  <div key={l}><b>{l}:</b> <Dash value={v} /></div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===== Modal ===== */}
        {modalOpen && (
          <AssignModal
            initial={editing}
            options={options}
            organizationFilter={organizationFilter}
            onClose={() => { setModalOpen(false); setEditing(null); }}
            onSave={handleSave}
          />
        )}
        </>}
      </div>
    </div>
  );
}
