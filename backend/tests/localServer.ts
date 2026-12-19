import { createServer } from 'node:http';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { createApiHandler } from '../amplify/functions/api/handler.ts';
import { handler as placeholderMatcherHandler } from '../amplify/functions/matcher-placeholder/handler.ts';
import { HttpError } from '../amplify/functions/shared/http.ts';
import type { MatcherClient } from '../amplify/functions/shared/matcherClient.ts';
import { SecretSantaService } from '../amplify/functions/shared/service.ts';
import type { MatcherInvokeRequest, MatcherInvokeResponse } from '../amplify/functions/shared/types.ts';
import { InMemoryRepository } from './inMemoryRepository.ts';

/**
 * Local matcher adapter:
 * - If `LOCAL_MATCHER_URL` is set (e.g. Member 3 running a local server), forwards the
 *   MatcherInvokeRequest over HTTP POST.
 * - Otherwise calls Member 3's placeholder Lambda handler (which returns 501 MATCHER_NOT_IMPLEMENTED).
 */
class LocalMatcherAdapter implements MatcherClient {
  async generateAssignments(input: MatcherInvokeRequest): Promise<MatcherInvokeResponse> {
    const matcherUrl = process.env.LOCAL_MATCHER_URL;
    if (matcherUrl) {
      const response = await fetch(matcherUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        throw new HttpError(
          502,
          'LOCAL_MATCHER_ERROR',
          `Local matcher URL responded with status ${response.status}`
        );
      }
      return (await response.json()) as MatcherInvokeResponse;
    }

    try {
      return await placeholderMatcherHandler(input);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('MATCHER_NOT_IMPLEMENTED')) {
        throw new HttpError(501, 'MATCHER_NOT_IMPLEMENTED', msg);
      }
      throw new HttpError(502, 'MATCHER_ERROR', msg);
    }
  }
}

const repo = new InMemoryRepository();
const service = new SecretSantaService(repo, new LocalMatcherAdapter());
const apiHandler = createApiHandler(() => service);

function buildClaimsFromHeaders(headers: Record<string, string | string[] | undefined>) {
  const userId = headers['x-mock-user-id'];
  const email = headers['x-mock-user-email'];
  const name = headers['x-mock-user-name'];

  if (typeof userId === 'string' && userId.trim()) {
    return {
      sub: userId.trim(),
      email: typeof email === 'string' && email.trim() ? email.trim() : `${userId.trim()}@local.test`,
      ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
    };
  }

  // Also support decoding an unsigned/Cognito-format JWT Bearer token in local dev
  const authHeader = headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as Record<
          string,
          unknown
        >;
      } catch {
        return undefined;
      }
    }
  }

  return undefined;
}

const port = Number(process.env.PORT ?? 4000);

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`);
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }
  const rawBody = chunks.length > 0 ? Buffer.concat(chunks).toString('utf-8') : null;
  const claims = buildClaimsFromHeaders(req.headers);

  const event = {
    httpMethod: req.method ?? 'GET',
    path: url.pathname,
    resource: url.pathname,
    queryStringParameters: Object.fromEntries(url.searchParams.entries()),
    headers: req.headers as Record<string, string>,
    body: rawBody,
    requestContext: {
      authorizer: claims ? { claims } : undefined,
    },
  } as unknown as APIGatewayProxyEvent;

  const result = await apiHandler(event);
  res.writeHead(result.statusCode, result.headers as Record<string, string>);
  res.end(result.body);
});

server.listen(port, () => {
  console.log(`Secret Santa local API server listening on http://localhost:${port}`);
  console.log('Pass headers `x-mock-user-id`, `x-mock-user-email`, `x-mock-user-name` to simulate Cognito auth.');
});
