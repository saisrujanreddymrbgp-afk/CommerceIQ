import { useState, useCallback } from 'react';
import {
  AuthUser,
  api,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  setAuthSession,
} from '../services/api';

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [token, setToken] = useState<string | null>(() => getStoredToken());

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setAuthSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const res = await api.signup(name, email, password);
    setAuthSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const loginDemo = useCallback(async () => {
    const res = await api.demoLogin();
    setAuthSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
  }, []);

  return {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    login,
    signup,
    loginDemo,
    logout,
  };
}
