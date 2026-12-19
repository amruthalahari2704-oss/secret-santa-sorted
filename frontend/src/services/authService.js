import { getExchangeLocal, normalizeCode, seedDemoExchangesIfEmpty } from './exchangeService';
import { seedDemoWishlistsIfEmpty } from './wishlistService';

const SESSION_STORAGE_KEY = 'sss_auth_session_v1';

export function getStoredSession() {
  seedDemoExchangesIfEmpty();
  seedDemoWishlistsIfEmpty();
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
 * Prototype authentication lookup using Email + Exchange Code.
 * Designed to be swapped with Amazon Cognito (Amplify Auth.signIn / fetchAuthSession).
 */
export function loginWithExchangeCredentials({ email, code }) {
  seedDemoExchangesIfEmpty();
  seedDemoWishlistsIfEmpty();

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
    participantId: participant.id,
    name: participant.name,
    email: participant.email,
    role: participant.id === exchange.organizerId ? 'organizer' : 'participant',
    exchangeCode: exchange.code,
    loggedInAt: new Date().toISOString(),
  };

  return saveSession(session);
}

/**
 * Placeholder hook for future Amazon Cognito JWT token retrieval.
 * Never hardcode tokens or secrets here.
 */
export async function getAuthToken() {
  return null;
}
