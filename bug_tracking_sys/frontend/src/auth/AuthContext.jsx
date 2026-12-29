import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import * as authApi from "../api/auth.js";

const AuthContext = createContext(null);

const ANONYMOUS = { status: "anonymous", user: null, error: null };
const UNKNOWN = { status: "unknown", user: null, error: null };

/**
 * Session-based authentication state. The session identifier lives only in an
 * HttpOnly cookie managed by Django; nothing is stored in localStorage.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState(UNKNOWN);
  const requestRef = useRef(0);

  const checkSession = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setState({ status: "checking", user: null, error: null });

    try {
      const data = await authApi.getCurrentUser();
      if (requestId !== requestRef.current) {
        return null;
      }
      const user = data?.user || null;
      if (!user) {
        setState(ANONYMOUS);
        return null;
      }
      setState({ status: "authenticated", user, error: null });
      return user;
    } catch (error) {
      if (requestId !== requestRef.current) {
        return null;
      }
      if (error?.status === 401 || error?.status === 403) {
        setState(ANONYMOUS);
        return null;
      }
      setState({
        status: "error",
        user: null,
        error: {
          code: error?.code || "session_check_failed",
          message:
            error?.message || "Unable to verify your session. Check the backend connection.",
        },
      });
      return null;
    }
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await authApi.login(credentials);
    requestRef.current += 1;
    const user = data?.user || null;
    setState({ status: "authenticated", user, error: null });
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      // A missing/expired session is already logged out from the user's view.
      if (error?.status !== 401 && error?.status !== 403) {
        throw error;
      }
    }
    requestRef.current += 1;
    setState(ANONYMOUS);
  }, []);

  const value = useMemo(
    () => ({
      status: state.status,
      user: state.user,
      error: state.error,
      login,
      logout,
      checkSession,
      refreshUser: checkSession,
      isAuthenticated: state.status === "authenticated" && Boolean(state.user),
    }),
    [state, login, logout, checkSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
