/**
 * API Abstraction Layer
 *
 * All frontend components communicate exclusively with this module.
 * In prototype mode (default), calls resolve against LocalStorage services.
 * To connect AWS API Gateway + Lambda + DynamoDB + Cognito:
 *   1. Set VITE_USE_MOCK_API=false
 *   2. Set VITE_API_BASE_URL=https://<api-id>.execute-api.<region>.amazonaws.com/prod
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
} from './exchangeService';
import {
  getWishlistCountsForExchange,
  getWishlistLocal,
  saveWishlistLocal,
} from './wishlistService';
import { getAuthToken } from './authService';

const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || '',
  useMock: import.meta.env.VITE_USE_MOCK_API !== 'false',
};

function simulateLatency(ms = 260) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
    throw new Error(data.message || 'API request failed.');
  }
  return data;
}

export async function createExchange(payload) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest('/exchanges', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  await simulateLatency(320);
  return createExchangeLocal(payload);
}

export async function joinExchange(payload) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest('/exchanges/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
  await simulateLatency(280);
  return joinExchangeLocal(payload);
}

export async function getExchange(exchangeCode) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(`/exchanges/${encodeURIComponent(exchangeCode)}`);
  }
  await simulateLatency(180);
  const exchange = getExchangeLocal(exchangeCode);
  if (!exchange) {
    throw new Error(`Exchange "${exchangeCode}" could not be found.`);
  }
  const wishlistCounts = getWishlistCountsForExchange(exchange.code);
  return {
    ...exchange,
    wishlistCounts,
  };
}

export async function saveWishlist(exchangeCode, participantId, items) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(
      `/exchanges/${encodeURIComponent(exchangeCode)}/wishlists/${encodeURIComponent(participantId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ items }),
      }
    );
  }
  await simulateLatency(220);
  return saveWishlistLocal(exchangeCode, participantId, items);
}

export async function getWishlist(exchangeCode, participantId) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(
      `/exchanges/${encodeURIComponent(exchangeCode)}/wishlists/${encodeURIComponent(participantId)}`
    );
  }
  await simulateLatency(160);
  return getWishlistLocal(exchangeCode, participantId);
}

export async function addRestriction(exchangeCode, pair) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(`/exchanges/${encodeURIComponent(exchangeCode)}/restrictions`, {
      method: 'POST',
      body: JSON.stringify(pair),
    });
  }
  await simulateLatency(200);
  return addRestrictionLocal(exchangeCode, pair);
}

export async function removeRestriction(exchangeCode, restrictionId) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(
      `/exchanges/${encodeURIComponent(exchangeCode)}/restrictions/${encodeURIComponent(restrictionId)}`,
      { method: 'DELETE' }
    );
  }
  await simulateLatency(180);
  return removeRestrictionLocal(exchangeCode, restrictionId);
}

export async function generateAssignments(exchangeCode) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(`/exchanges/${encodeURIComponent(exchangeCode)}/assign`, {
      method: 'POST',
    });
  }
  await simulateLatency(420);
  return generateAssignmentsLocal(exchangeCode);
}

export async function getMyAssignment(exchangeCode, participantId) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(
      `/exchanges/${encodeURIComponent(exchangeCode)}/my-assignment?participantId=${encodeURIComponent(participantId)}`
    );
  }
  await simulateLatency(300);
  const assignment = getMyAssignmentLocal(exchangeCode, participantId);
  if (!assignment.ready) {
    return assignment;
  }
  const recipientWishlist = getWishlistLocal(exchangeCode, assignment.recipient.id);
  return {
    ...assignment,
    wishlist: recipientWishlist,
  };
}

export async function removeParticipant(exchangeCode, participantId) {
  if (!API_CONFIG.useMock && API_CONFIG.baseUrl) {
    return awsRequest(
      `/exchanges/${encodeURIComponent(exchangeCode)}/participants/${encodeURIComponent(participantId)}`,
      { method: 'DELETE' }
    );
  }
  await simulateLatency(240);
  return removeParticipantLocal(exchangeCode, participantId);
}
