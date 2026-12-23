// api.js
import axios from "axios";
import { API_BASE_URL } from "./config";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 180000, // ✅ Changed from 30000 to 180000 (3 minutes)
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (token && token !== 'undefined' && token !== 'null') {
      config.headers.Authorization = `Token ${token}`;
      console.log(`✅ Token added to request: ${config.url}`);
    } else {
      console.log(`⚠️ No token found for request: ${config.url}`);
    }
    console.log(`📤 ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  (error) => {
    console.error('Request Error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    console.log(`📥 ${response.status} ${response.config.url}`);
    return response;
  },
  (error) => {
    console.error('Response Error:', error.response?.status, error.response?.data);
    
    if (error.response?.status === 401) {
      console.log('Unauthorized! Clearing tokens...');
      localStorage.removeItem('token');
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user_name');
      localStorage.removeItem('user_code');
      localStorage.removeItem('user_email');
      
      if (!window.location.pathname.includes('/auth')) {
        window.location.href = '/auth?mode=login';
      }
    }
    
    return Promise.reject(error);
  }
);

export default api;

// ===== Permissions page =====
export const fetchPeople = () => api.get("/permissions/people/").then((res) => res.data);
export const fetchMyPermissions = () => api.get("/permissions/me/").then((res) => res.data);
export const syncCatalog = (items) => api.post("/permissions/catalog/", { items }).then((res) => res.data);
export const grantAccess = (userIds, permissions) =>
  api.post("/permissions/grant/", { userIds, permissions }).then((res) => res.data);

// ===== Studio: marks, certificate, question bank, templates =====
const data = (res) => res.data;
const coursePath = (id) => `/courses/${encodeURIComponent(id)}`;
export const submitAttempt = (courseId, answers, name) => api.post(`${coursePath(courseId)}/attempts/`, { answers, name }).then(data);
export const saveCertificateDesign = (courseId, design) => api.put(`${coursePath(courseId)}/certificate/`, design).then(data);
export const fetchQuestions = () => api.get("/questions/").then(data);
export const createQuestions = (body) => api.post("/questions/", body).then(data);
export const updateQuestion = (id, body) => api.put(`/questions/${id}/`, body).then(data);
export const deleteQuestion = (id) => api.delete(`/questions/${id}/`).then(data);
export const fetchTemplates = () => api.get("/templates/").then(data);
export const createTemplate = (body) => api.post("/templates/", body).then(data);
export const updateTemplate = (id, body) => api.put(`/templates/${String(id).replace("custom-", "")}/`, body).then(data);
export const deleteTemplate = (id) => api.delete(`/templates/${String(id).replace("custom-", "")}/`).then(data);
export const errorText = (e) => {
  const d = e?.response?.data;
  return (Array.isArray(d) ? d[0] : d?.detail) || e?.message || "Server error";
};