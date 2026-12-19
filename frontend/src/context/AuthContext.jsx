import { createContext, useContext, useMemo, useState } from 'react';
import {
  clearSession,
  getStoredSession,
  loginWithExchangeCredentials,
  saveSession,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getStoredSession());

  const login = ({ email, code }) => {
    const nextSession = loginWithExchangeCredentials({ email, code });
    setSession(nextSession);
    return nextSession;
  };

  const setSessionFromExchange = ({ exchange, participant }) => {
    const nextSession = saveSession({
      participantId: participant.id,
      name: participant.name,
      email: participant.email,
      role: participant.id === exchange.organizerId ? 'organizer' : 'participant',
      exchangeCode: exchange.code,
      loggedInAt: new Date().toISOString(),
    });
    setSession(nextSession);
    return nextSession;
  };

  const logout = () => {
    clearSession();
    setSession(null);
  };

  const value = useMemo(
    () => ({
      session,
      isAuthenticated: Boolean(session?.participantId && session?.exchangeCode),
      isOrganizer: session?.role === 'organizer',
      login,
      setSessionFromExchange,
      logout,
    }),
    [session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
