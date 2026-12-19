import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { getExchangeLocal, normalizeCode, seedDemoExchangesIfEmpty } from './exchangeService';
import { seedDemoNotificationsIfEmpty } from './notificationService';
import { seedDemoWishlistsIfEmpty } from './wishlistService';

const SESSION_STORAGE_KEY = 'sss_auth_session_v1';

// Never allow mock authentication in production builds.
const IS_PROD_BUILD = Boolean(import.meta.env.PROD);
const USE_MOCK_API = IS_PROD_BUILD ? false : import.meta.env.VITE_USE_MOCK_API !== 'false';
const COGNITO_USER_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID || '';
const COGNITO_USER_POOL_CLIENT_ID = import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID || '';
const AWS_REGION = import.meta.env.VITE_AWS_REGION || 'ap-south-1';

export const AUTH_CONFIG = {
  isMockMode: USE_MOCK_API,
  isAwsMode: !USE_MOCK_API,
  isProdBuild: IS_PROD_BUILD,
  isCognitoConfigured: Boolean(COGNITO_USER_POOL_ID && COGNITO_USER_POOL_CLIENT_ID),
  region: AWS_REGION,
  modeLabel: USE_MOCK_API ? 'Local Mock Mode (No AWS)' : 'Amazon Cognito (AWS)',
};

/**
 * Translates Amazon Cognito error codes into clear, user-friendly messages
 * without exposing raw internal diagnostics.
 */
export function formatCognitoError(err, fallback = 'Authentication failed. Please try again.') {
  const code = err?.name || err?.code || '';
  switch (code) {
    case 'NotAuthorizedException':
      return 'Incorrect email or password. Please double-check and try again.';
    case 'UserNotConfirmedException':
      return 'Your email address is not verified yet. Enter the OTP code sent to your email or resend a new code.';
    case 'UsernameExistsException':
      return 'An account with this email already exists. Please sign in or reset your password.';
    case 'CodeMismatchException':
      return 'Invalid verification code. Please check your email and enter the latest 6-digit code.';
    case 'ExpiredCodeException':
      return 'This verification code has expired. Please request a new code and try again.';
    case 'InvalidPasswordException':
      return 'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.';
    case 'LimitExceededException':
    case 'TooManyRequestsException':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'UserNotFoundException':
      return 'No account was found for that email address.';
    case 'InvalidParameterException':
      return err?.message || 'Please check the entered details and try again.';
    case 'PasswordResetRequiredException':
      return 'A password reset is required for this account. Use Forgot Password to set a new password.';
    case 'NetworkError':
      return 'Network error while contacting Amazon Cognito. Check your internet connection and try again.';
    default:
      return err?.message || fallback;
  }
}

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
  if (!AUTH_CONFIG.isMockMode) {
    throw new Error('Local mock login is disabled in AWS/production mode. Use Amazon Cognito sign-in.');
  }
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
 * Resends the email verification OTP code via Amazon Cognito.
 */
export async function cognitoResendSignUpCode(email) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const result = await resendSignUpCode({
    username: normalizedEmail,
  });
  return {
    destination: result.destination || normalizedEmail,
    deliveryMedium: result.deliveryMedium || 'EMAIL',
  };
}

/**
 * Starts the Amazon Cognito Forgot Password OTP flow.
 */
export async function cognitoRequestPasswordReset(email) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const result = await resetPassword({
    username: normalizedEmail,
  });
  return {
    isPasswordReset: result.isPasswordReset,
    nextStep: result.nextStep,
    email: normalizedEmail,
  };
}

/**
 * Completes the Amazon Cognito Reset Password flow using the email OTP code.
 */
export async function cognitoConfirmPasswordReset({ email, code, newPassword }) {
  ensureCognitoReady();
  const normalizedEmail = email.trim().toLowerCase();
  await confirmResetPassword({
    username: normalizedEmail,
    confirmationCode: code.trim(),
    newPassword,
  });
  return { email: normalizedEmail };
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
    // Clear any stale Cognito session so expired/revoked sessions do not persist in UI state.
    const existing = getStoredSession();
    if (existing?.authMode === 'cognito') {
      clearSession();
    }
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
 * Amplify automatically refreshes expired tokens when a valid refresh token exists.
 * Returns `null` in local mock mode only. Never hardcodes tokens or secrets.
 */
export async function getAuthToken() {
  if (AUTH_CONFIG.isMockMode) {
    return null;
  }
  ensureCognitoReady();

  const authSession = await fetchAuthSession({ forceRefresh: false });
  const idToken = authSession.tokens?.idToken?.toString();
  if (!idToken) {
    clearSession();
    throw new Error('Your AWS Cognito session has expired. Please sign in again.');
  }
  return idToken;
}
