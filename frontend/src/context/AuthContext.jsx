import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AUTH_CONFIG,
  clearSession,
  cognitoConfirmSignUp,
  cognitoSignIn,
  cognitoSignOut,
  cognitoSignUp,
  getCognitoCurrentSession,
  getStoredSession,
  loginWithExchangeCredentials,
  saveSession,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getStoredSession());
  const [authReady, setAuthReady] = useState(AUTH_CONFIG.isMockMode);

  useEffect(() => {
    let active = true;
    if (AUTH_CONFIG.isMockMode) {
      setAuthReady(true);
      return undefined;
    }

    getCognitoCurrentSession()
      .then((cognitoSession) => {
        if (!active) return;
        setSession(cognitoSession);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Local Mock Mode login (Email + Exchange Code)
  const login = ({ email, code }) => {
    const nextSession = loginWithExchangeCredentials({ email, code });
    setSession(nextSession);
    return nextSession;
  };

  // Amazon Cognito login / register / confirm (AWS mode)
  const cognitoLogin = async ({ email, password }) => {
    const result = await cognitoSignIn({ email, password });
    if (result.isSignedIn && result.session) {
      setSession(result.session);
    }
    return result;
  };

  const cognitoRegister = async ({ email, password, name }) => {
    return cognitoSignUp({ email, password, name });
  };

  const cognitoConfirm = async ({ email, code }) => {
    return cognitoConfirmSignUp({ email, code });
  };

  const setSessionFromExchange = ({ exchange, participant, isOrganizer: explicitOrganizer }) => {
    const existing = getStoredSession();
    const exchangeId = exchange.exchangeId || exchange.id || exchange.code;
    const exchangeCode = exchange.code || exchange.joinCode || exchangeId;
    const participantId = participant.participantId || participant.id;
    const organizerFlag =
      typeof explicitOrganizer === 'boolean'
        ? explicitOrganizer
        : exchange.organizerId === participantId ||
          (existing?.userId && exchange.organizerId === existing.userId);

    const nextSession = saveSession({
      authMode: AUTH_CONFIG.isMockMode ? 'mock' : 'cognito',
      userId: existing?.userId || participant.userId || participantId,
      participantId,
      name: participant.name || existing?.name || 'Participant',
      email: participant.email || existing?.email || '',
      role: organizerFlag ? 'organizer' : 'participant',
      exchangeId,
      exchangeCode,
      loggedInAt: new Date().toISOString(),
    });
    setSession(nextSession);
    return nextSession;
  };

  const logout = async () => {
    if (AUTH_CONFIG.isAwsMode) {
      await cognitoSignOut();
    } else {
      clearSession();
    }
    setSession(null);
  };

  const hasActiveExchange = Boolean(
    session?.participantId && (session?.exchangeId || session?.exchangeCode)
  );
  const isCognitoSignedIn = Boolean(session?.authMode === 'cognito' && session?.userId);

  const value = useMemo(
    () => ({
      session,
      authReady,
      isMockMode: AUTH_CONFIG.isMockMode,
      isAwsMode: AUTH_CONFIG.isAwsMode,
      isCognitoConfigured: AUTH_CONFIG.isCognitoConfigured,
      authModeLabel: AUTH_CONFIG.modeLabel,
      isCognitoSignedIn,
      isAuthenticated: hasActiveExchange,
      isOrganizer: session?.role === 'organizer',
      login,
      cognitoLogin,
      cognitoRegister,
      cognitoConfirm,
      setSessionFromExchange,
      logout,
    }),
    [session, authReady, hasActiveExchange, isCognitoSignedIn]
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
