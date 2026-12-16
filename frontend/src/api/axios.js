/**
 * Shared Axios client for the UNI ERP API.
 *  - attaches the JWT access token to every request
 *  - if the access token has expired (401), refreshes it once and retries
 *  - if the refresh fails, clears the session and fires an "auth:logout" event
 */
import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

const ACCESS_KEY = "uni_erp_access";
const REFRESH_KEY = "uni_erp_refresh";

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY);
  },
  save({ access, refresh }) {
    if (access) localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

const api = axios.create({ baseURL: API_URL, timeout: 10000 });

api.interceptors.request.use((config) => {
  const token = tokens.access;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// One refresh at a time, even if several requests fail together.
let refreshPromise = null;
function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh/`, { refresh: tokens.refresh })
      .then((res) => {
        tokens.save(res.data); // contains a new access (and a rotated refresh) token
        return res.data.access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || "";
    const isAuthCall = url.includes("/auth/login/") || url.includes("/auth/refresh/");

    if (status === 401 && original && !original._retry && !isAuthCall && tokens.refresh) {
      original._retry = true;
      try {
        const access = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${access}`;
        return api(original);
      } catch {
        tokens.clear();
        window.dispatchEvent(new Event("auth:logout"));
      }
    }
    return Promise.reject(error);
  }
);

export default api;

/** Turn any Axios/DRF error into one readable sentence. */
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (error?.code === "ERR_NETWORK") return "Cannot reach the server. Is the backend running?";
  const data = error?.response?.data;
  if (!data || typeof data === "string") return fallback;
  if (data.detail) return Array.isArray(data.detail) ? data.detail[0] : data.detail;
  const [field, messages] = Object.entries(data)[0] || [];
  if (!field) return fallback;
  const text = Array.isArray(messages) ? messages[0] : String(messages);
  return field === "non_field_errors" ? text : `${field.replace(/_/g, " ")}: ${text}`;
}

/** DRF field errors -> { field: "first message" } for showing under inputs. */
export function fieldErrors(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== "object" || data.detail) return {};
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])
  );
}
