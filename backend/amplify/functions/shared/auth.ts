import type { APIGatewayProxyEvent } from 'aws-lambda';
import { HttpError } from './http.ts';
import type { AuthenticatedUser } from './types.ts';

type ClaimsRecord = Record<string, unknown>;

function readStringClaim(claims: ClaimsRecord, key: string): string | undefined {
  const value = claims[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * Extracts the authenticated Cognito user identity from an API Gateway REST event.
 *
 * Security notes:
 * - In AWS, API Gateway's CognitoUserPoolsAuthorizer verifies the JWT signature,
 *   expiration, audience, and issuer before invoking Lambda, and populates
 *   `event.requestContext.authorizer.claims`.
 * - We also support HTTP API v2 JWT shape (`authorizer.jwt.claims`) for flexibility.
 * - Never trust a client-supplied `userId` in the request body or query params.
 */
export function getAuthenticatedUser(event: APIGatewayProxyEvent): AuthenticatedUser {
  const authorizer = event.requestContext?.authorizer as
    | {
        claims?: ClaimsRecord;
        jwt?: { claims?: ClaimsRecord };
      }
    | undefined;

  const claims = authorizer?.claims ?? authorizer?.jwt?.claims;

  if (!claims) {
    throw new HttpError(
      401,
      'UNAUTHORIZED',
      'Missing verified Cognito authentication claims.'
    );
  }

  const userId = readStringClaim(claims, 'sub');
  if (!userId) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Cognito token is missing the `sub` claim.');
  }

  const email =
    readStringClaim(claims, 'email') ??
    readStringClaim(claims, 'cognito:username') ??
    `${userId}@unknown.local`;

  const name =
    readStringClaim(claims, 'name') ??
    readStringClaim(claims, 'given_name') ??
    readStringClaim(claims, 'preferred_username');

  return {
    userId,
    email,
    ...(name ? { name } : {}),
  };
}
