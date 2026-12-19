import assert from 'node:assert/strict';
import test from 'node:test';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { createApiHandler } from '../amplify/functions/api/handler.ts';
import { handler as placeholderMatcherHandler } from '../amplify/functions/matcher-placeholder/handler.ts';
import { HttpError } from '../amplify/functions/shared/http.ts';
import type { MatcherClient } from '../amplify/functions/shared/matcherClient.ts';
import { SecretSantaService } from '../amplify/functions/shared/service.ts';
import type {
  MatcherAssignmentPair,
  MatcherInvokeRequest,
  MatcherInvokeResponse,
} from '../amplify/functions/shared/types.ts';
import { InMemoryRepository } from './inMemoryRepository.ts';

function makeApiEvent(options: {
  method: 'GET' | 'POST' | 'OPTIONS';
  path: string;
  body?: unknown;
  query?: Record<string, string>;
  user?: { sub: string; email: string; name?: string } | null;
}): APIGatewayProxyEvent {
  return {
    httpMethod: options.method,
    path: options.path,
    resource: options.path,
    queryStringParameters: options.query ?? null,
    body: options.body !== undefined ? JSON.stringify(options.body) : null,
    requestContext: {
      authorizer:
        options.user === null
          ? undefined
          : {
              claims: options.user ?? {
                sub: 'user-default',
                email: 'default@example.com',
              },
            },
    },
  } as unknown as APIGatewayProxyEvent;
}

class StubMatcherClient implements MatcherClient {
  public readonly calls: MatcherInvokeRequest[] = [];
  private readonly responder: (req: MatcherInvokeRequest) => MatcherAssignmentPair[];

  constructor(responder: (req: MatcherInvokeRequest) => MatcherAssignmentPair[]) {
    this.responder = responder;
  }

  async generateAssignments(input: MatcherInvokeRequest): Promise<MatcherInvokeResponse> {
    this.calls.push(input);
    return {
      exchangeId: input.exchangeId,
      assignments: this.responder(input),
    };
  }
}

test('rejects unauthenticated requests with 401', async () => {
  const repo = new InMemoryRepository();
  const matcher = new StubMatcherClient(() => []);
  const handler = createApiHandler(() => new SecretSantaService(repo, matcher));

  const res = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/exchanges',
      body: { name: 'Office Santa', budget: 25 },
      user: null,
    })
  );

  assert.equal(res.statusCode, 401);
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.error.code, 'UNAUTHORIZED');
});

test('full Secret Santa lifecycle, security isolation, and dropout redraw', async () => {
  const repo = new InMemoryRepository();
  const aliceUser = { sub: 'cognito-alice', email: 'alice@example.com', name: 'Alice' };
  const bobUser = { sub: 'cognito-bob', email: 'bob@example.com', name: 'Bob' };
  const carolUser = { sub: 'cognito-carol', email: 'carol@example.com', name: 'Carol' };
  const daveUser = { sub: 'cognito-dave', email: 'dave@example.com', name: 'Dave' };
  const outsiderUser = { sub: 'cognito-eve', email: 'eve@example.com', name: 'Eve' };

  let alicePid = '';
  let bobPid = '';
  let carolPid = '';
  let davePid = '';

  // Predetermined test fixture outputs (NOT a matching algorithm)
  const stubMatcher = new StubMatcherClient((req) => {
    if (req.mode === 'INITIAL_DRAW') {
      // Respect Alice -> !Bob restriction by assigning Alice -> Carol -> Bob -> Dave -> Alice
      return [
        { giverId: alicePid, recipientId: carolPid },
        { giverId: carolPid, recipientId: bobPid },
        { giverId: bobPid, recipientId: davePid },
        { giverId: davePid, recipientId: alicePid },
      ];
    }
    // Redraw after Bob drops out: Alice -> Carol -> Dave -> Alice
    return [
      { giverId: alicePid, recipientId: carolPid },
      { giverId: carolPid, recipientId: davePid },
      { giverId: davePid, recipientId: alicePid },
    ];
  });

  const handler = createApiHandler(() => new SecretSantaService(repo, stubMatcher));

  // 1. Alice creates an exchange
  const createRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/exchanges',
      body: { name: 'Winter Friends 2026', budget: 30 },
      user: aliceUser,
    })
  );
  assert.equal(createRes.statusCode, 201);
  const created = JSON.parse(createRes.body);
  const exchangeId = created.exchange.exchangeId as string;
  const joinCode = created.exchange.joinCode as string;
  alicePid = created.participant.participantId;
  assert.equal(created.exchange.organizerId, aliceUser.sub);
  assert.equal(created.exchange.status, 'OPEN');

  // 2. Bob, Carol, Dave join using joinCode
  const joinBob = await handler(
    makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: bobUser })
  );
  assert.equal(joinBob.statusCode, 201);
  bobPid = JSON.parse(joinBob.body).participant.participantId;

  const joinCarol = await handler(
    makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: carolUser })
  );
  assert.equal(joinCarol.statusCode, 201);
  carolPid = JSON.parse(joinCarol.body).participant.participantId;

  const joinDave = await handler(
    makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: daveUser })
  );
  assert.equal(joinDave.statusCode, 201);
  davePid = JSON.parse(joinDave.body).participant.participantId;

  // 3. Carol saves wishlist
  const wishlistRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/wishlist',
      body: {
        exchangeId,
        gifts: ['Pour-over coffee kettle', { title: 'Cozy socks', estimatedPrice: 15 }],
      },
      user: carolUser,
    })
  );
  assert.equal(wishlistRes.statusCode, 200);

  // 4. Outsider cannot save wishlist or view exchange details
  const outsiderWishlist = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/wishlist',
      body: { exchangeId, gifts: ['Sneaky gift'] },
      user: outsiderUser,
    })
  );
  assert.equal(outsiderWishlist.statusCode, 403);

  const outsiderDetails = await handler(
    makeApiEvent({
      method: 'GET',
      path: `/exchanges/${exchangeId}`,
      user: outsiderUser,
    })
  );
  assert.equal(outsiderDetails.statusCode, 403);

  // 5. Alice adds restriction: Alice cannot draw Bob
  const restrictionRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/restrictions',
      body: { exchangeId, forbiddenRecipientId: bobPid },
      user: aliceUser,
    })
  );
  assert.equal(restrictionRes.statusCode, 201);

  // 6. Non-organizer (Bob) cannot initiate draw
  const unauthorizedDraw = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/draw',
      body: { exchangeId },
      user: bobUser,
    })
  );
  assert.equal(unauthorizedDraw.statusCode, 403);
  assert.equal(JSON.parse(unauthorizedDraw.body).error.code, 'FORBIDDEN_NOT_ORGANIZER');

  // 7. Organizer (Alice) initiates draw
  const drawRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/draw',
      body: { exchangeId },
      user: aliceUser,
    })
  );
  assert.equal(drawRes.statusCode, 200);
  const drawBody = JSON.parse(drawRes.body);
  assert.equal(drawBody.status, 'DRAWN');
  assert.equal(drawBody.participantCount, 4);
  // Security: full assignment list must NEVER appear in draw response
  assert.equal(drawBody.assignments, undefined);

  // 8. Alice retrieves ONLY her own assignment (Carol + Carol's wishlist)
  const aliceAssignmentRes = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/my-assignment',
      query: { exchangeId },
      user: aliceUser,
    })
  );
  assert.equal(aliceAssignmentRes.statusCode, 200);
  const aliceAssignment = JSON.parse(aliceAssignmentRes.body);
  assert.equal(aliceAssignment.giver.participantId, alicePid);
  assert.equal(aliceAssignment.recipient.participantId, carolPid);
  assert.equal(aliceAssignment.recipient.name, 'Carol');
  assert.equal(aliceAssignment.recipientWishlist.length, 2);

  // Outsider cannot retrieve assignment
  const outsiderAssignment = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/my-assignment',
      query: { exchangeId },
      user: outsiderUser,
    })
  );
  assert.equal(outsiderAssignment.statusCode, 403);

  // 9. Bob drops out -> triggers REDRAW_AFTER_DROPOUT without leaking assignments
  const dropoutRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/dropout',
      body: { exchangeId },
      user: bobUser,
    })
  );
  assert.equal(dropoutRes.statusCode, 200);
  const dropoutBody = JSON.parse(dropoutRes.body);
  assert.equal(dropoutBody.redrawn, true);
  assert.equal(dropoutBody.droppedOutParticipantId, bobPid);
  assert.equal(dropoutBody.assignments, undefined);

  // Dropped-out Bob can no longer retrieve an assignment
  const bobAssignmentAfterDropout = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/my-assignment',
      query: { exchangeId },
      user: bobUser,
    })
  );
  assert.equal(bobAssignmentAfterDropout.statusCode, 403);

  // Verify matcher received REDRAW_AFTER_DROPOUT with remaining 3 active participants
  assert.equal(stubMatcher.calls.length, 2);
  assert.equal(stubMatcher.calls[1].mode, 'REDRAW_AFTER_DROPOUT');
  assert.equal(stubMatcher.calls[1].participants.length, 3);
  assert.equal(stubMatcher.calls[1].droppedOutParticipantId, bobPid);
});

test('placeholder matcher returns 501 MATCHER_NOT_IMPLEMENTED cleanly', async () => {
  const repo = new InMemoryRepository();
  const aliceUser = { sub: 'u1', email: 'u1@example.com', name: 'Alice' };
  const bobUser = { sub: 'u2', email: 'u2@example.com', name: 'Bob' };

  const placeholderAdapter: MatcherClient = {
    async generateAssignments(input) {
      try {
        return await placeholderMatcherHandler(input);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('MATCHER_NOT_IMPLEMENTED')) {
          throw new HttpError(501, 'MATCHER_NOT_IMPLEMENTED', msg);
        }
        throw err;
      }
    },
  };

  const handler = createApiHandler(() => new SecretSantaService(repo, placeholderAdapter));

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Placeholder Test', budget: 20 },
          user: aliceUser,
        })
      )
    ).body
  );

  await handler(
    makeApiEvent({
      method: 'POST',
      path: '/exchanges/join',
      body: { joinCode: created.exchange.joinCode },
      user: bobUser,
    })
  );

  const drawRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/draw',
      body: { exchangeId: created.exchange.exchangeId },
      user: aliceUser,
    })
  );

  assert.equal(drawRes.statusCode, 501);
  assert.equal(JSON.parse(drawRes.body).error.code, 'MATCHER_NOT_IMPLEMENTED');
});

test('rejects invalid matcher output that violates restrictions or self-draw', async () => {
  const repo = new InMemoryRepository();
  const aliceUser = { sub: 'u1', email: 'u1@example.com', name: 'Alice' };
  const bobUser = { sub: 'u2', email: 'u2@example.com', name: 'Bob' };

  let alicePid = '';
  const badMatcher = new StubMatcherClient(() => [
    { giverId: alicePid, recipientId: alicePid }, // self-draw violation!
    { giverId: 'other', recipientId: 'other' },
  ]);

  const handler = createApiHandler(() => new SecretSantaService(repo, badMatcher));

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Validation Test', budget: 20 },
          user: aliceUser,
        })
      )
    ).body
  );
  alicePid = created.participant.participantId;

  await handler(
    makeApiEvent({
      method: 'POST',
      path: '/exchanges/join',
      body: { joinCode: created.exchange.joinCode },
      user: bobUser,
    })
  );

  const drawRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/draw',
      body: { exchangeId: created.exchange.exchangeId },
      user: aliceUser,
    })
  );

  assert.equal(drawRes.statusCode, 502);
  assert.equal(JSON.parse(drawRes.body).error.code, 'INVALID_MATCHER_RESULT');
});
