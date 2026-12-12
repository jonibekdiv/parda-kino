// Autentifikatsiya holati (Context API) va himoyalangan yo'llar
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, setToken, refreshSession, onSessionChange } from './api.js';
import { Loading } from './components/States.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = tekshirilmoqda
  const queryClient = useQueryClient();
  const [mfaToken, setMfaToken] = useState(null); // ikkinchi bosqich kutilmoqda

  useEffect(() => {
    onSessionChange(setUser);
    refreshSession().catch(() => setUser(null));
  }, []);

  const value = useMemo(() => {
    const start = ({ accessToken, user: next, mfaToken: pending }) => {
      if (pending) return setMfaToken(pending);
      setMfaToken(null);
      setToken(accessToken);
      setUser(next);
      queryClient.clear();
    };
    return {
      user,
      setUser,
      start,
      mfaToken,
      cancelMfa: () => setMfaToken(null),
      async login(body) { start((await api.post('/auth/login', body)).data); },
      async register(body) {
        const { data } = await api.post('/auth/register', body);
        start(data);
        return data;
      },
      async logout() {
        await api.post('/auth/logout');
        setToken(null);
        setUser(null);
        queryClient.clear();
      },
      reload: async () => setUser((await api.get('/auth/me')).data.user),
    };
  }, [user, mfaToken, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function Protected({ admin, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}
