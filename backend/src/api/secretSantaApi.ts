import { getConfiguredApiEndpoint } from '../amplifyConfig.ts';
import { getCognitoIdToken } from '../auth/authService.ts';
import type {
  AddRestrictionInput,
  CreateExchangeInput,
  DropoutInput,
  Exchange,
  GiftItem,
  JoinExchangeInput,
  MyAssignmentResponse,
  Participant,
  Restriction,
  UpsertWishlistInput,
  Wishlist,
} from '../../amplify/functions/shared/types.ts';

export interface ApiClientOptions {
  /** Override base API URL (defaults to `amplify_outputs.json` custom.API.SecretSantaApi.endpoint) */
  baseUrl?: string;
  /** Override token provider (defaults to Cognito ID token via Amplify `fetchAuthSession`) */
  getAuthHeader?: () => Promise<Record<string, string>>;
}

export class SecretSantaApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'SecretSantaApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function createSecretSantaApiClient(options: ApiClientOptions = {}) {
  const resolveBaseUrl = (): string => {
    const base = (options.baseUrl ?? getConfiguredApiEndpoint()).replace(/\/+$/, '');
    if (!base) {
      throw new Error(
        'Secret Santa API endpoint is not configured. Call configureSecretSantaAmplify(outputs) or pass baseUrl.'
      );
    }
    return base;
  };

  const resolveHeaders = async (): Promise<Record<string, string>> => {
    if (options.getAuthHeader) {
      return options.getAuthHeader();
    }
    const token = await getCognitoIdToken();
    return {
      Authorization: `Bearer ${token}`,
    };
  };

  async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const authHeaders = await resolveHeaders();
    const response = await fetch(`${resolveBaseUrl()}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const data = (await response.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };

    if (!response.ok) {
      throw new SecretSantaApiError(
        response.status,
        data.error?.code ?? 'API_ERROR',
        data.error?.message ?? `Request failed with status ${response.status}`
      );
    }

    return data as T;
  }

  return {
    createExchange(input: CreateExchangeInput) {
      return request<{ exchange: Exchange; participant: Participant }>(
        'POST',
        '/exchanges',
        input
      );
    },

    joinExchange(input: JoinExchangeInput) {
      return request<{ exchange: Exchange; participant: Participant; alreadyJoined: boolean }>(
        'POST',
        '/exchanges/join',
        input
      );
    },

    listMyExchanges() {
      return request<{
        exchanges: Array<{
          exchange: Exchange;
          participant: Participant;
          isOrganizer: boolean;
        }>;
      }>('GET', '/exchanges');
    },

    getExchangeDetails(exchangeId: string) {
      return request<{
        exchange: Exchange;
        isOrganizer: boolean;
        currentParticipant: Participant;
        participants: Array<Pick<Participant, 'participantId' | 'name' | 'status' | 'joinedAt'>>;
        myWishlist: GiftItem[];
        myRestrictions: Array<Pick<Restriction, 'restrictionId' | 'forbiddenRecipientId'>>;
      }>('GET', `/exchanges/${encodeURIComponent(exchangeId)}`);
    },

    saveWishlist(input: UpsertWishlistInput) {
      return request<{ wishlist: Wishlist }>('POST', '/wishlist', input);
    },

    addRestriction(input: AddRestrictionInput) {
      return request<{ restriction: Restriction; alreadyExists: boolean }>(
        'POST',
        '/restrictions',
        input
      );
    },

    triggerDraw(exchangeId: string) {
      return request<{
        message: string;
        exchangeId: string;
        status: 'DRAWN';
        participantCount: number;
      }>('POST', '/draw', { exchangeId });
    },

    getMyAssignment(exchangeId: string) {
      return request<MyAssignmentResponse>(
        'GET',
        `/my-assignment?exchangeId=${encodeURIComponent(exchangeId)}`
      );
    },

    dropout(input: DropoutInput) {
      return request<{
        message: string;
        exchangeId: string;
        droppedOutParticipantId: string;
        status: 'OPEN' | 'DRAWN' | 'COMPLETED';
        redrawn: boolean;
      }>('POST', '/dropout', input);
    },
  };
}

/**
 * Default client instance using Amplify's configured Cognito session & endpoint.
 */
export const secretSantaApi = createSecretSantaApiClient();
