import { Amplify } from 'aws-amplify';
import {
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { getExchangeLocal, normalizeCode, seedDemoExchangesIfEmpty } from './exchangeService';
import { seedDemoNotificationsIfEmpty } from './notificationService';
import { seedDemoWishlistsIfEmpty } from './wishlistService';

const SESSION_STORAGE_KEY = 'sss_auth_session_v1';

const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== 'false';
const COGNITO_USER_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID || '';
const COGNITO_USER_POOL_CLIENT_ID = import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID || '';
const AWS_REGION = import.meta.env.VITE_AWS_REGION || 'ap-south-1';

export const AUTH_CONFIG = {
  isMockMode: USE_MOCK_API,
  isAwsMode: !USE_MOCK_API,
  isCognitoConfigured: Boolean(COGNITO_USER_POOL_ID && COGNITO_USER_POOL_CLIENT_ID),
  region: AWS_REGION,
  modeLabel: USE_MOCK_API ? 'Local Mock Mode (No AWS)' : 'Amazon Cognito (AWS)',
};

let amplifyConfigured = false;

/**
 * Configures AWS Amplify Auth for Amazon Cognito when AWS mode env vars are provided.
 * Never places AWS secret keys or access keys in frontend code.
 */
export function configureAmplifyAuth() {
  if (amplifyConfigured || !AUTH_CONFIG.isCognitoConfigured) {
    return false;
  }

  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: COGNITO_USER_POOL_ID,
        userPoolClientId: COGNITO_USER_POOL_CLIENT_ID,
        loginWith: {
          email: true,
        },
      },
    },
  });
  amplifyConfigured = true;
  return true;
}

function ensureCognitoReady() {
  if (!AUTH_CONFIG.isCognitoConfigured) {
    throw new Error(
      'Amazon Cognito is not configured. Set VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_USER_POOL_CLIENT_ID in frontend/.env, or keep VITE_USE_MOCK_API=true for local mock mode.'
    );
  }
  configureAmplifyAuth();
}

export function getStoredSession() {
  if (AUTH_CONFIG.isMockMode) {
    seedDemoExchangesIfEmpty();
    seedDemoWishlistsIfEmpty();
    seedDemoNotificationsIfEmpty();
  }
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

/**
 * LOCAL MOCK ONLY authentication using Email + Exchange Code.
 * Clearly separated from Amazon Cognito authentication.
 */
export function loginWithExchangeCredentials({ email, code }) {
  seedDemoExchangesIfEmpty();
  seedDemoWishlistsIfEmpty();
  seedDemoNotificationsIfEmpty();

  const normalizedCode = normalizeCode(code);
  const normalizedEmail = email.trim().toLowerCase();

  const exchange = getExchangeLocal(normalizedCode);
  if (!exchange) {
    throw new Error(`No exchange found for code "${normalizedCode}".`);
  }

  const participant = exchange.participants.find(
    (p) => p.email.toLowerCase() === normalizedEmail
  );

  if (!participant) {
    throw new Error(
      `No participant with "${normalizedEmail}" was found in exchange "${normalizedCode}". Join the exchange first.`
    );
  }

  const session = {
    authMode: 'mock',
    userId: participant.id,
    participantId: participant.id,
    name: participant.name,
    email: participant.email,
    role: participant.id === exchange.organizerId ? 'organizer' : 'participant',
    exchangeId: exchange.code,
    exchangeCode: exchange.code,
    loggedInAt: new Date().toISOString(),
  };

  return saveSession(session);
}

/**
 * Amazon Cognito Sign-Up (AWS mode).
 */
export async function cognitoSignUp({ email, password, name }) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const result = await signUp({
    username: normalizedEmail,
    password,
    options: {
      userAttributes: {
        email: normalizedEmail,
        ...(name?.trim() ? { name: name.trim() } : {}),
      },
    },
  });
  return {
    isSignUpComplete: result.isSignUpComplete,
    nextStep: result.nextStep,
    email: normalizedEmail,
  };
}

/**
 * Amazon Cognito Email Verification Code Confirmation (AWS mode).
 */
export async function cognitoConfirmSignUp({ email, code }) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const result = await confirmSignUp({
    username: normalizedEmail,
    confirmationCode: code.trim(),
  });
  return {
    isSignUpComplete: result.isSignUpComplete,
    nextStep: result.nextStep,
  };
}

/**
 * Amazon Cognito Sign-In (AWS mode).
 * Reads verified identity claims (`sub`, `email`, `name`) from the Cognito ID token.
 */
export async function cognitoSignIn({ email, password }) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const result = await signIn({
    username: normalizedEmail,
    password,
  });

  if (!result.isSignedIn) {
    return {
      isSignedIn: false,
      nextStep: result.nextStep,
    };
  }

  const cognitoSession = await getCognitoCurrentSession();
  return {
    isSignedIn: true,
    session: cognitoSession,
  };
}

/**
 * Fetches current verified Amazon Cognito user session and merges any stored active exchange selection.
 */
export async function getCognitoCurrentSession() {
  if (!AUTH_CONFIG.isCognitoConfigured) {
    return null;
  }
  configureAmplifyAuth();

  try {
    const [currentUser, authSession] = await Promise.all([
      getCurrentUser(),
      fetchAuthSession(),
    ]);
    const payload = authSession.tokens?.idToken?.payload || {};
    const existing = getStoredSession();
    const keepExchange = existing?.authMode === 'cognito' && existing?.userId === currentUser.userId;

    const session = {
      authMode: 'cognito',
      userId: String(payload.sub || currentUser.userId),
      email: String(payload.email || currentUser.signInDetails?.loginId || ''),
      name: String(
        payload.name ||
          payload.given_name ||
          String(payload.email || 'Participant').split('@')[0]
      ),
      participantId: keepExchange ? existing.participantId : null,
      exchangeId: keepExchange ? existing.exchangeId : null,
      exchangeCode: keepExchange ? existing.exchangeCode : null,
      role: keepExchange ? existing.role : 'participant',
      loggedInAt: keepExchange ? existing.loggedInAt : new Date().toISOString(),
    };

    return saveSession(session);
  } catch {
    return null;
  }
}

/**
 * Amazon Cognito Sign-Out (AWS mode).
 */
export async function cognitoSignOut() {
  if (AUTH_CONFIG.isCognitoConfigured) {
    configureAmplifyAuth();
    await signOut().catch(() => {});
  }
  clearSession();
}

/**
 * Retrieves the verified Cognito ID JWT token for API Gateway's CognitoUserPoolsAuthorizer.
 * Returns `null` in local mock mode. Never hardcodes tokens or secrets.
 */
export async function getAuthToken() {
  if (AUTH_CONFIG.isMockMode) {
    return null;
  }
  ensureCognitoReady();

  const authSession = await fetchAuthSession();
  const idToken = authSession.tokens?.idToken?.toString();
  if (!idToken) {
    throw new Error('Your AWS Cognito session has expired. Please sign in again.');
  }
  return idToken;
}
