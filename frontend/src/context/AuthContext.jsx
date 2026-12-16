import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { tokens } from "../api/axios";

const AuthContext = createContext(null);

/** Each role has its own dashboard URL: /student, /faculty, /admin */
export const dashboardPath = (role) => `/${role}`;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // If a token is already stored, wait for GET /auth/me/ before deciding who is signed in.
  const [loading, setLoading] = useState(Boolean(tokens.access));

  // Restore the session after a page refresh.
  useEffect(() => {
    if (!tokens.access) return undefined;
    let cancelled = false;
    api
      .get("/auth/me/")
      .then((res) => {
        if (!cancelled) setUser(res.data);
      })
      .catch(() => tokens.clear())
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // axios.js fires this when a token refresh fails.
  useEffect(() => {
    const onForcedLogout = () => setUser(null);
    window.addEventListener("auth:logout", onForcedLogout);
    return () => window.removeEventListener("auth:logout", onForcedLogout);
  }, []);

  const login = useCallback(async ({ role, username, password }) => {
    const { data } = await api.post("/auth/login/", { role, username, password });
    tokens.save({ access: data.access, refresh: data.refresh });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokens.refresh) await api.post("/auth/logout/", { refresh: tokens.refresh });
    } catch {
      /* token already invalid — nothing to do */
    }
    tokens.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, updateUser: setUser }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
