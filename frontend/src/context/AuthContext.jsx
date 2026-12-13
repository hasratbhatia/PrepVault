import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient } from "../api/client";

const AuthContext = createContext(null);

export function getDashboardPath(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "working_professional") return "/professional/dashboard";
  return "/student/dashboard";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const token = localStorage.getItem("pv_access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await apiClient.get("/auth/me");
      setUser(data.user);
    } catch {
      localStorage.removeItem("pv_access_token");
      localStorage.removeItem("pv_refresh_token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const _persistTokens = (data) => {
    localStorage.setItem("pv_access_token", data.access_token);
    localStorage.setItem("pv_refresh_token", data.refresh_token);
    setUser(data.user);
    return data;
  };

  const login = async (email, password) => {
    const { data } = await apiClient.post("/auth/login", { email, password });
    return _persistTokens(data);
  };

  const adminLogin = async (email, password) => {
    const { data } = await apiClient.post("/auth/admin/login", { email, password });
    return _persistTokens(data);
  };

  const registerStudent = async (payload) => {
    const { data } = await apiClient.post("/auth/register/student", payload);
    return _persistTokens(data);
  };

  const registerProfessional = async (payload) => {
    const { data } = await apiClient.post("/auth/register/professional", payload);
    return _persistTokens(data);
  };

  const logout = async () => {
    try {
      await apiClient.post("/auth/logout");
    } catch {
      // Ignore network errors on stateless logout
    }
    localStorage.removeItem("pv_access_token");
    localStorage.removeItem("pv_refresh_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshUser: loadSession,
        login,
        adminLogin,
        registerStudent,
        registerProfessional,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
