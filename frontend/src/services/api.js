/**
 * API Abstraction Layer
 *
 * All frontend components communicate exclusively with this module.
 * - Local mock mode (default, VITE_USE_MOCK_API !== 'false'): uses LocalStorage services.
 * - AWS mode (VITE_USE_MOCK_API=false + VITE_API_BASE_URL): calls API Gateway + Lambda + DynamoDB
 *   with verified Amazon Cognito JWT Bearer tokens.
 */

import {
  addRestrictionLocal,
  createExchangeLocal,
  generateAssignmentsLocal,
  getExchangeLocal,
  getMyAssignmentLocal,
  joinExchangeLocal,
  removeParticipantLocal,
  removeRestrictionLocal,
  updateExchangeLocal,
} from './exchangeService';
import {
  listNotificationsLocal,
  markNotificationReadLocal,
} from './notificationService';
import {
  getWishlistCountsForExchange,
  getWishlistLocal,
  saveWishlistLocal,
} from './wishlistService';
import { AUTH_CONFIG, getAuthToken, getStoredSession } from './authService';

export const API_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, ''),
  useMock: AUTH_CONFIG.isMockMode,
};

function isAwsActive() {
  if (API_CONFIG.useMock) {
    return false;
  }
  if (!API_CONFIG.baseUrl) {
    throw new Error(
      'AWS API endpoint is not configured. Set VITE_API_BASE_URL in frontend/.env before running in AWS/production mode.'
    );
  }
  return true;
}

function simulateLatency(ms = 220) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeAwsExchange(rawExchange) {
  if (!rawExchange) return null;
  const rawStatus = String(rawExchange.status || 'OPEN').toUpperCase();
  return {
    ...rawExchange,
    id: rawExchange.exchangeId || rawExchange.id,
    exchangeId: rawExchange.exchangeId || rawExchange.id,
    code: rawExchange.joinCode || rawExchange.code || rawExchange.exchangeId,
    status: rawStatus === 'DRAWN' || rawStatus === 'COMPLETED' ? 'assigned' : 'open',
    rawStatus,
  };
}

function normalizeAwsParticipant(rawParticipant) {
  if (!rawParticipant) return null;
  return {
    ...rawParticipant,
    id: rawParticipant.participantId || rawParticipant.id,
    participantId: rawParticipant.participantId || rawParticipant.id,
  };
}

function normalizeGiftFromAws(gift, idx) {
  if (typeof gift === 'string') {
    return {
      id: `wish_${idx}`,
      title: gift,
      description: '',
      estimatedPrice: 0,
      productUrl: '',
    };
  }
  return {
    id: gift.id || `wish_${idx}_${(gift.title || '').slice(0, 8).replace(/\W+/g, '')}`,
    title: gift.title || '',
    description: gift.notes || gift.description || '',
    estimatedPrice: Number(gift.estimatedPrice || 0),
    productUrl: gift.url || gift.productUrl || '',
  };
}

function serializeGiftForAws(item) {
  if (typeof item === 'string') {
    return item.trim();
  }
  const payload = { title: String(item.title || '').trim() };
  const notes = item.description || item.notes;
  if (notes && String(notes).trim()) {
    payload.notes = String(notes).trim();
  }
  const url = item.productUrl || item.url;
  if (url && String(url).trim()) {
    payload.url = String(url).trim();
  }
  const price = Number(item.estimatedPrice);
  if (Number.isFinite(price) && price > 0) {
    payload.estimatedPrice = price;
  }
  return payload;
}

/**
 * Common AWS request helper with Cognito JWT Bearer header and backend error parsing.
 * Backend returns: { error: { code, message } }
 */
async function awsRequest(path, options = {}) {
  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      `API request failed (${response.status}).`;
    const error = new Error(message);
    error.code = data?.error?.code || null;
    error.status = response.status;
    throw error;
  }

  return data;
}

// ======================
// Exchange APIs
// ======================

export async function createExchange(payload) {
  if (isAwsActive()) {
    const res = await awsRequest('/exchanges', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        budget: Number(payload.budget),
        ...(payload.organizerName ? { organizerName: payload.organizerName } : {}),
      }),
    });
    return {
      exchange: normalizeAwsExchange(res.exchange),
      participant: normalizeAwsParticipant(res.participant),
      isOrganizer: true,
    };
  }
  await simulateLatency(280);
  return createExchangeLocal(payload);
}

export async function joinExchange(payload) {
  if (isAwsActive()) {
    const res = await awsRequest('/exchanges/join', {
      method: 'POST',
      body: JSON.stringify({
        joinCode: payload.joinCode || payload.code,
        ...(payload.name ? { name: payload.name } : {}),
      }),
    });
    return {
      exchange: normalizeAwsExchange(res.exchange),
      participant: normalizeAwsParticipant(res.participant),
      alreadyJoined: Boolean(res.alreadyJoined),
    };
  }
  await simulateLatency(240);
  return joinExchangeLocal(payload);
}

export async function listMyExchanges() {
  if (isAwsActive()) {
    const res = await awsRequest('/exchanges');
    return {
      exchanges: (res.exchanges || []).map((entry) => ({
        exchange: normalizeAwsExchange(entry.exchange),
        participant: normalizeAwsParticipant(entry.participant),
        isOrganizer: Boolean(entry.isOrganizer),
      })),
    };
  }
  return { exchanges: [] };
}

/**
 * Get exchange details by exchangeId (AWS) or exchangeCode (local mock).
 */
export async function getExchange(exchangeRef) {
  if (isAwsActive()) {
    const res = await awsRequest(`/exchanges/${encodeURIComponent(exchangeRef)}`);
    const exchange = normalizeAwsExchange(res.exchange);
    const currentParticipant = normalizeAwsParticipant(res.currentParticipant);
    const participants = (res.participants || []).map(normalizeAwsParticipant);
    const organizerParticipantId = res.isOrganizer ? currentParticipant?.id : '';
    const restrictions = (res.myRestrictions || []).map((r) => ({
      id: r.restrictionId,
      restrictionId: r.restrictionId,
      participantAId: currentParticipant?.id,
      participantBId: r.forbiddenRecipientId,
      reason: 'Private pairing restriction',
    }));

    return {
      ...exchange,
      isOrganizer: Boolean(res.isOrganizer),
      organizerId: organizerParticipantId || exchange.organizerId,
      currentParticipant,
      participants,
      restrictions,
      myWishlist: (res.myWishlist || []).map(normalizeGiftFromAws),
      wishlistCounts: {},
    };
  }
  await simulateLatency(160);
  const exchange = getExchangeLocal(exchangeRef);
  if (!exchange) {
    throw new Error(`Exchange "${exchangeRef}" could not be found.`);
  }
  const wishlistCounts = getWishlistCountsForExchange(exchange.code);
  return {
    ...exchange,
    wishlistCounts,
  };
}

/**
 * Organizer-only PATCH /exchanges/{exchangeId} for budget and exchange name settings.
 */
export async function updateExchange(exchangeRef, updates) {
  if (isAwsActive()) {
    const body = {};
    if (updates.name !== undefined) body.name = String(updates.name).trim();
    if (updates.budget !== undefined) body.budget = Number(updates.budget);
    const res = await awsRequest(`/exchanges/${encodeURIComponent(exchangeRef)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return { exchange: normalizeAwsExchange(res.exchange) };
  }
  await simulateLatency(220);
  return updateExchangeLocal(exchangeRef, updates);
}

// ======================
// Wishlist APIs
// ======================

/**
 * Saves the caller's private wishlist.
 * Supports `(exchangeRef, participantId, items)` and legacy 2-arg `(exchangeRef, items)`.
 * In AWS mode, participant identity is derived strictly from the verified Cognito JWT.
 */
export async function saveWishlist(exchangeRef, participantIdOrItems, maybeItems) {
  const isTwoArg = Array.isArray(participantIdOrItems) && maybeItems === undefined;
  const participantId = isTwoArg ? getStoredSession()?.participantId : participantIdOrItems;
  const items = isTwoArg ? participantIdOrItems : maybeItems;

  if (isAwsActive()) {
    const res = await awsRequest('/wishlist', {
      method: 'POST',
      body: JSON.stringify({
        exchangeId: exchangeRef,
        gifts: (items || []).map(serializeGiftForAws),
      }),
    });
    return (res.wishlist?.gifts || []).map(normalizeGiftFromAws);
  }
  await simulateLatency(200);
  return saveWishlistLocal(exchangeRef, participantId, items || []);
}

/**
 * Retrieves the caller's private wishlist via GET /wishlist?exchangeId=...
 */
export async function getWishlist(exchangeRef, participantId) {
  if (isAwsActive()) {
    const res = await awsRequest(`/wishlist?exchangeId=${encodeURIComponent(exchangeRef)}`);
    return (res.gifts || []).map(normalizeGiftFromAws);
  }
  await simulateLatency(150);
  return getWishlistLocal(exchangeRef, participantId);
}

// ======================
// Restrictions APIs
// ======================

/**
 * Adds a pairing restriction.
 * Accepts `{ participantAId, participantBId, reason }`, `{ forbiddenRecipientId }`, or a string ID.
 */
export async function addRestriction(exchangeRef, pairOrForbiddenId) {
  if (isAwsActive()) {
    const session = getStoredSession();
    let forbiddenRecipientId = '';

    if (typeof pairOrForbiddenId === 'string') {
      forbiddenRecipientId = pairOrForbiddenId;
    } else if (pairOrForbiddenId?.forbiddenRecipientId) {
      forbiddenRecipientId = pairOrForbiddenId.forbiddenRecipientId;
    } else if (pairOrForbiddenId?.participantAId && pairOrForbiddenId?.participantBId) {
      if (pairOrForbiddenId.participantAId === session?.participantId) {
        forbiddenRecipientId = pairOrForbiddenId.participantBId;
      } else if (pairOrForbiddenId.participantBId === session?.participantId) {
        forbiddenRecipientId = pairOrForbiddenId.participantAId;
      } else {
        throw new Error(
          'In AWS mode, restrictions apply to your own pairing. Select yourself as one side of the pair.'
        );
      }
    }

    if (!forbiddenRecipientId) {
      throw new Error('Select a participant to restrict from pairing with you.');
    }

    return awsRequest('/restrictions', {
      method: 'POST',
      body: JSON.stringify({
        exchangeId: exchangeRef,
        forbiddenRecipientId,
      }),
    });
  }

  await simulateLatency(180);
  const pair =
    typeof pairOrForbiddenId === 'string'
      ? {
          participantAId: getStoredSession()?.participantId,
          participantBId: pairOrForbiddenId,
          reason: '',
        }
      : pairOrForbiddenId?.forbiddenRecipientId
        ? {
            participantAId: getStoredSession()?.participantId,
            participantBId: pairOrForbiddenId.forbiddenRecipientId,
            reason: pairOrForbiddenId.reason || '',
          }
        : pairOrForbiddenId;

  return addRestrictionLocal(exchangeRef, pair);
}

/**
 * Removes a pairing restriction via DELETE /restrictions/{restrictionId}?exchangeId=...
 */
export async function removeRestriction(exchangeRef, restrictionId) {
  if (isAwsActive()) {
    return awsRequest(
      `/restrictions/${encodeURIComponent(restrictionId)}?exchangeId=${encodeURIComponent(exchangeRef)}`,
      { method: 'DELETE' }
    );
  }
  await simulateLatency(160);
  return removeRestrictionLocal(exchangeRef, restrictionId);
}

// ======================
// Draw / Matching APIs
// ======================

export async function generateAssignments(exchangeRef) {
  if (isAwsActive()) {
    return awsRequest('/draw', {
      method: 'POST',
      body: JSON.stringify({ exchangeId: exchangeRef }),
    });
  }
  await simulateLatency(380);
  return generateAssignmentsLocal(exchangeRef);
}

/**
 * Retrieves ONLY the authenticated caller's own Secret Santa assignment.
 * In AWS mode, identity is derived strictly from the Cognito JWT (never trusts browser participantId).
 */
export async function getMyAssignment(exchangeRef, participantId) {
  if (isAwsActive()) {
    try {
      const res = await awsRequest(
        `/my-assignment?exchangeId=${encodeURIComponent(exchangeRef)}`
      );
      return {
        ready: true,
        exchangeId: res.exchangeId,
        exchangeName: res.exchangeName,
        budget: res.budget,
        status: res.status,
        giver: res.giver,
        recipient: {
          id: res.recipient?.participantId,
          participantId: res.recipient?.participantId,
          name: res.recipient?.name,
          city: null,
        },
        wishlist: (res.recipientWishlist || []).map(normalizeGiftFromAws),
      };
    } catch (err) {
      if (err.code === 'DRAW_NOT_COMPLETED') {
        return {
          ready: false,
          exchangeName: '',
          budget: 0,
        };
      }
      throw err;
    }
  }

  await simulateLatency(260);
  const resolvedPid = participantId || getStoredSession()?.participantId;
  const assignment = getMyAssignmentLocal(exchangeRef, resolvedPid);
  if (!assignment?.ready) {
    return assignment;
  }
  const recipientWishlist = getWishlistLocal(exchangeRef, assignment.recipient?.id);
  return {
    ...assignment,
    wishlist: recipientWishlist,
  };
}

// ======================
// Dropout / Remove Participant
// ======================

export async function removeParticipant(exchangeRef, participantId) {
  if (isAwsActive()) {
    return awsRequest('/dropout', {
      method: 'POST',
      body: JSON.stringify({
        exchangeId: exchangeRef,
        participantId,
      }),
    });
  }
  await simulateLatency(220);
  return removeParticipantLocal(exchangeRef, participantId);
}

// ======================
// Private Notifications APIs
// ======================

export async function listNotifications(exchangeRef) {
  if (isAwsActive()) {
    const qs = exchangeRef ? `?exchangeId=${encodeURIComponent(exchangeRef)}` : '';
    return awsRequest(`/notifications${qs}`);
  }
  await simulateLatency(120);
  const session = getStoredSession();
  return listNotificationsLocal(session?.userId || session?.participantId, exchangeRef);
}

export async function markNotificationRead(notificationId) {
  if (isAwsActive()) {
    return awsRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
    });
  }
  await simulateLatency(100);
  const session = getStoredSession();
  return markNotificationReadLocal(session?.userId || session?.participantId, notificationId);
}
