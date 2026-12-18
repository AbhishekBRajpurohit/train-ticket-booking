import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import client from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));

  // On page load, validate the stored token so a refresh keeps the user logged in.
  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    client.get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const authenticate = useCallback(async (path, body) => {
    const res = await client.post(path, body);
    localStorage.setItem('token', res.data.token);
    setUser(res.data.user);
  }, []);

  const login = (body) => authenticate('/auth/login', body);
  const register = (body) => authenticate('/auth/register', body);
  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
