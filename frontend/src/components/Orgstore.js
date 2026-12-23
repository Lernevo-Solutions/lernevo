// Orgstore.js
// Organizations come from the backend (organization.py). No seed / demo data.

import { useEffect, useSyncExternalStore } from "react";
import api from "../api";

// All calls go through api.js: base URL, Token header and 401 handling live there.
async function request(url, { method = "get", body } = {}) {
  try {
    const response = await api.request({ url, method, data: body });
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    throw new Error(error.response?.data?.detail || (status ? `Request failed (${status})` : "Cannot reach the server."));
  }
}

async function listOrganizations() {
  const rows = [];
  let page = 1;
  let pages = 1;
  do {
    const data = await request(`/organizations/?page=${page}&page_size=100`);
    rows.push(...data.results);
    pages = data.pages;
    page += 1;
  } while (page <= pages);
  return rows;
}

export const organizationApi = {
  create: (values) => request("/organizations/", { method: "post", body: values }),
  update: (id, values) => request(`/organizations/${id}/`, { method: "patch", body: values }),
  remove: (id) => request(`/organizations/${id}/`, { method: "delete" }),
  employees: async (id) => (await request(`/organizations/${id}/employees/`)).results,
  addEmployee: (id, values) => request(`/organizations/${id}/employees/`, { method: "post", body: values }),
};

// ---------- stores ----------
function createStore(initial) {
  let value = initial;
  const listeners = new Set();
  return {
    get: () => value,
    set: (next) => {
      value = typeof next === "function" ? next(value) : next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

// Assignments and users are still browser-only (not yet connected to the API).
function persistedStore(key) {
  const load = () => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch (err) { return []; }
  };
  const store = createStore(load());
  const setValue = store.set;
  store.set = (next) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(store.get())); } catch (err) { /* ignore */ }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => { if (e.key === key) setValue(load()); });
  }
  return store;
}

const orgStore = createStore([]);
const orgStatus = createStore({ loading: true, error: "" });
const asgStore = persistedStore("lv-assignments");
const usrStore = persistedStore("lv-users");

let latestLoad = 0;
export async function reloadOrganizations() {
  const current = ++latestLoad;
  orgStatus.set({ loading: true, error: "" });
  try {
    const rows = await listOrganizations();
    if (current !== latestLoad) return;
    orgStore.set(rows);
    orgStatus.set({ loading: false, error: "" });
  } catch (err) {
    if (current !== latestLoad) return;
    orgStore.set([]);
    orgStatus.set({ loading: false, error: err.message });
  }
}

const useStore = (store) => [
  useSyncExternalStore(store.subscribe, store.get),
  store.set,
];

export function useOrganizations() {
  const [organizations, setOrganizations] = useStore(orgStore);
  const [status] = useStore(orgStatus);
  useEffect(() => { reloadOrganizations(); }, []);
  return [organizations, setOrganizations, { ...status, reload: reloadOrganizations }];
}
export const useAssignments = () => useStore(asgStore);
export const useUsers = () => useStore(usrStore);

// Assignment id -> Timesheet/Scheduler employee id
export const ASSIGNED_ID_OFFSET = 1000000;

// Turn assignments into the "employee" shape Timesheet + Scheduler use.
export function assignmentsToPeople(assignments, organizations) {
  const deptOf = Object.fromEntries(organizations.map((o) => [o.name, o.department]));
  return assignments
    .filter((a) => a.userName && a.status !== "Inactive")
    .map((a) => ({
      id: ASSIGNED_ID_OFFSET + Number(a.id),
      assignmentId: a.id,
      name: a.userName,
      email: a.email,
      role: a.jobCode || "Associate",
      dept: deptOf[a.organization] || "General",
      org: a.organization || "",
      startDate: a.startDate || "",
      rule: "general",
      leaves: [],
    }));
}