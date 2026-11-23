import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [csrfToken, setCsrfToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState('');

  useEffect(() => {
    let active = true;

    authApi.getCurrentUser()
      .then((result) => {
        if (active) {
          setUser(result.user);
          setCsrfToken(result.csrfToken);
        }
      })
      .catch((error) => {
        if (active && error.status !== 401) {
          setBootstrapError(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleExpiredSession() {
      setUser(null);
      setCsrfToken(null);
    }
    window.addEventListener('auth:expired', handleExpiredSession);
    return () => window.removeEventListener('auth:expired', handleExpiredSession);
  }, []);

  async function register(credentials) {
    return authApi.register(credentials);
  }

  async function login(credentials) {
    const result = await authApi.login(credentials);
    setUser(result.user);
    setCsrfToken(result.csrfToken);
    setBootstrapError('');
    return result.user;
  }

  async function logout() {
    await authApi.logout(csrfToken);
    setUser(null);
    setCsrfToken(null);
  }

  const value = useMemo(() => ({
    user,
    csrfToken,
    isLoading,
    bootstrapError,
    register,
    login,
    logout,
  }), [user, isLoading, bootstrapError, csrfToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }

  return context;
}
