import type { APIGatewayProxyResult } from 'aws-lambda';

export class HttpError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const ALLOWED_METHODS = 'GET,POST,PATCH,DELETE,OPTIONS';
const ALLOWED_HEADERS = 'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token';
const DEFAULT_LOCAL_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

/**
 * Resolves the configured CORS allow-list without falling back to wildcard `*`.
 * Checks `ALLOWED_ORIGINS` (comma-separated) and `ALLOWED_ORIGIN`.
 */
export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGIN ?? '';
  const configured = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0 && origin !== '*');

  if (configured.length > 0) {
    return configured;
  }

  return DEFAULT_LOCAL_ORIGINS;
}

/**
 * Builds strict CORS headers.
 * Never returns `Access-Control-Allow-Origin: *`.
 */
export function buildCorsHeaders(requestOrigin?: string): Record<string, string> {
  const allowedOrigins = getAllowedOrigins();
  const normalizedRequest = requestOrigin?.trim().replace(/\/+$/, '');
  const matchedOrigin =
    normalizedRequest && allowedOrigins.includes(normalizedRequest)
      ? normalizedRequest
      : undefined;

  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Allow-Methods': ALLOWED_METHODS,
    Vary: 'Origin',
    ...(matchedOrigin ? { 'Access-Control-Allow-Origin': matchedOrigin } : {}),
  };
}

export const CORS_HEADERS: Record<string, string> = buildCorsHeaders();

export function jsonResponse(
  statusCode: number,
  payload: unknown,
  requestOrigin?: string
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: buildCorsHeaders(requestOrigin),
    body: JSON.stringify(payload),
  };
}

export function errorResponse(error: unknown, requestOrigin?: string): APIGatewayProxyResult {
  if (error instanceof HttpError) {
    return jsonResponse(
      error.statusCode,
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      requestOrigin
    );
  }

  console.error('Unhandled error in API Lambda:', error);
  return jsonResponse(
    500,
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred.',
      },
    },
    requestOrigin
  );
}

export function parseJsonBody<T>(rawBody: string | null): T {
  if (!rawBody) {
    throw new HttpError(400, 'EMPTY_BODY', 'Request body is required.');
  }

  try {
    return JSON.parse(rawBody) as T;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
}
