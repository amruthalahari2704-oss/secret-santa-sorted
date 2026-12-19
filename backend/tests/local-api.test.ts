import assert from 'node:assert/strict';
import test from 'node:test';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { createApiHandler } from '../amplify/functions/api/handler.ts';
import { handler as placeholderMatcherHandler } from '../amplify/functions/matcher-placeholder/handler.ts';
import { DynamoRepository } from '../amplify/functions/shared/dynamoRepository.ts';
import { buildCorsHeaders, HttpError } from '../amplify/functions/shared/http.ts';
import { LambdaMatcherClient, type MatcherClient } from '../amplify/functions/shared/matcherClient.ts';
import { SecretSantaService } from '../amplify/functions/shared/service.ts';
import type {
  MatcherAssignmentPair,
  MatcherInvokeRequest,
  MatcherInvokeResponse,
} from '../amplify/functions/shared/types.ts';
import { InMemoryRepository } from './inMemoryRepository.ts';

function makeApiEvent(options: {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS';
  path: string;
  body?: unknown;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  user?: { sub: string; email: string; name?: string } | null;
}): APIGatewayProxyEvent {
  return {
    httpMethod: options.method,
    path: options.path,
    resource: options.path,
    queryStringParameters: options.query ?? null,
    headers: options.headers ?? {},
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

test('GET /wishlist returns only caller wishlist and blocks outsiders', async () => {
  const repo = new InMemoryRepository();
  const aliceUser = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bobUser = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  const eveUser = { sub: 'eve', email: 'eve@example.com', name: 'Eve' };
  const handler = createApiHandler(
    () => new SecretSantaService(repo, new StubMatcherClient(() => []))
  );

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Wishlist Privacy', budget: 40 },
          user: aliceUser,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  const alicePid = created.participant.participantId as string;

  await handler(
    makeApiEvent({
      method: 'POST',
      path: '/exchanges/join',
      body: { joinCode: created.exchange.joinCode },
      user: bobUser,
    })
  );

  await handler(
    makeApiEvent({
      method: 'POST',
      path: '/wishlist',
      body: { exchangeId, gifts: ['Ceramic Mug'] },
      user: aliceUser,
    })
  );
  await handler(
    makeApiEvent({
      method: 'POST',
      path: '/wishlist',
      body: { exchangeId, gifts: ['Mechanical Keyboard'] },
      user: bobUser,
    })
  );

  // Even if Bob passes Alice's participantId, backend ignores it and returns Bob's own wishlist
  const bobGet = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/wishlist',
      query: { exchangeId, participantId: alicePid },
      user: bobUser,
    })
  );
  assert.equal(bobGet.statusCode, 200);
  const bobBody = JSON.parse(bobGet.body);
  assert.deepEqual(bobBody.gifts, ['Mechanical Keyboard']);

  // Outsider gets 403
  const eveGet = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/wishlist',
      query: { exchangeId },
      user: eveUser,
    })
  );
  assert.equal(eveGet.statusCode, 403);

  // Unauthenticated gets 401
  const unauthGet = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/wishlist',
      query: { exchangeId },
      user: null,
    })
  );
  assert.equal(unauthGet.statusCode, 401);
});

test('DELETE /restrictions/{restrictionId} enforces ownership, organizer override, and open state', async () => {
  const repo = new InMemoryRepository();
  const alice = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bob = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  const carol = { sub: 'carol', email: 'carol@example.com', name: 'Carol' };
  let alicePid = '';
  let bobPid = '';
  let carolPid = '';

  const matcher = new StubMatcherClient(() => [
    { giverId: alicePid, recipientId: bobPid },
    { giverId: bobPid, recipientId: carolPid },
    { giverId: carolPid, recipientId: alicePid },
  ]);
  const handler = createApiHandler(() => new SecretSantaService(repo, matcher));

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Restriction Delete Test', budget: 25 },
          user: alice,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  const joinCode = created.exchange.joinCode as string;
  alicePid = created.participant.participantId;
  bobPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: bob })
      )
    ).body
  ).participant.participantId;
  carolPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: carol })
      )
    ).body
  ).participant.participantId;

  const r1 = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/restrictions',
          body: { exchangeId, forbiddenRecipientId: carolPid },
          user: bob,
        })
      )
    ).body
  ).restriction.restrictionId as string;

  // Carol cannot delete Bob's restriction
  const carolDelete = await handler(
    makeApiEvent({ method: 'DELETE', path: `/restrictions/${r1}`, user: carol })
  );
  assert.equal(carolDelete.statusCode, 403);

  // Bob can delete his own restriction
  const bobDelete = await handler(
    makeApiEvent({ method: 'DELETE', path: `/restrictions/${r1}`, user: bob })
  );
  assert.equal(bobDelete.statusCode, 200);
  assert.equal(JSON.parse(bobDelete.body).deletedRestrictionId, r1);

  // Deleting again returns 404
  const secondDelete = await handler(
    makeApiEvent({ method: 'DELETE', path: `/restrictions/${r1}`, user: bob })
  );
  assert.equal(secondDelete.statusCode, 404);

  // Organizer Alice can delete Carol's restriction
  const r2 = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/restrictions',
          body: { exchangeId, forbiddenRecipientId: bobPid },
          user: carol,
        })
      )
    ).body
  ).restriction.restrictionId as string;
  const aliceDelete = await handler(
    makeApiEvent({ method: 'DELETE', path: `/restrictions/${r2}`, user: alice })
  );
  assert.equal(aliceDelete.statusCode, 200);

  // Add r3, draw, and confirm post-draw delete is blocked with 409
  const r3 = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/restrictions',
          body: { exchangeId, forbiddenRecipientId: carolPid },
          user: alice,
        })
      )
    ).body
  ).restriction.restrictionId as string;

  await handler(
    makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })
  );

  const postDrawDelete = await handler(
    makeApiEvent({ method: 'DELETE', path: `/restrictions/${r3}`, user: alice })
  );
  assert.equal(postDrawDelete.statusCode, 409);
  assert.equal(JSON.parse(postDrawDelete.body).error.code, 'EXCHANGE_ALREADY_DRAWN');
});

test('PATCH /exchanges/{exchangeId} updates budget/name for organizer and notifies members', async () => {
  const repo = new InMemoryRepository();
  const alice = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bob = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  let alicePid = '';
  let bobPid = '';

  const handler = createApiHandler(
    () =>
      new SecretSantaService(
        repo,
        new StubMatcherClient(() => [
          { giverId: alicePid, recipientId: bobPid },
          { giverId: bobPid, recipientId: alicePid },
        ])
      )
  );

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Initial Exchange', budget: 25 },
          user: alice,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  alicePid = created.participant.participantId;
  bobPid = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges/join',
          body: { joinCode: created.exchange.joinCode },
          user: bob,
        })
      )
    ).body
  ).participant.participantId;

  // Non-organizer rejected with 403
  const bobPatch = await handler(
    makeApiEvent({
      method: 'PATCH',
      path: `/exchanges/${exchangeId}`,
      body: { budget: 100 },
      user: bob,
    })
  );
  assert.equal(bobPatch.statusCode, 403);

  // Invalid budget rejected with 400
  const invalidBudget = await handler(
    makeApiEvent({
      method: 'PATCH',
      path: `/exchanges/${exchangeId}`,
      body: { budget: -10 },
      user: alice,
    })
  );
  assert.equal(invalidBudget.statusCode, 400);

  // Empty update rejected with 400
  const emptyPatch = await handler(
    makeApiEvent({
      method: 'PATCH',
      path: `/exchanges/${exchangeId}`,
      body: {},
      user: alice,
    })
  );
  assert.equal(emptyPatch.statusCode, 400);

  // Organizer succeeds
  const validPatch = await handler(
    makeApiEvent({
      method: 'PATCH',
      path: `/exchanges/${exchangeId}`,
      body: { name: 'Winter Gala 2026', budget: 50 },
      user: alice,
    })
  );
  assert.equal(validPatch.statusCode, 200);
  const updated = JSON.parse(validPatch.body).exchange;
  assert.equal(updated.name, 'Winter Gala 2026');
  assert.equal(updated.budget, 50);

  // Bob received BUDGET_UPDATED notification
  const bobNotifs = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'GET', path: '/notifications', user: bob })
      )
    ).body
  );
  assert.ok(bobNotifs.notifications.some((n: { type: string }) => n.type === 'BUDGET_UPDATED'));

  // After draw, PATCH returns 409
  await handler(
    makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })
  );
  const postDrawPatch = await handler(
    makeApiEvent({
      method: 'PATCH',
      path: `/exchanges/${exchangeId}`,
      body: { budget: 60 },
      user: alice,
    })
  );
  assert.equal(postDrawPatch.statusCode, 409);
});

test('prevents concurrent duplicate draws and preserves first assignment set', async () => {
  const repo = new InMemoryRepository();
  const alice = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bob = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  const carol = { sub: 'carol', email: 'carol@example.com', name: 'Carol' };
  let alicePid = '';
  let bobPid = '';
  let carolPid = '';
  let drawAttempt = 0;

  const matcher: MatcherClient = {
    async generateAssignments(input) {
      drawAttempt += 1;
      const attempt = drawAttempt;
      // Delay slightly so both concurrent calls pass the initial status read.
      await new Promise((resolve) => setTimeout(resolve, 15));
      return {
        exchangeId: input.exchangeId,
        assignments:
          attempt === 1
            ? [
                { giverId: alicePid, recipientId: bobPid },
                { giverId: bobPid, recipientId: carolPid },
                { giverId: carolPid, recipientId: alicePid },
              ]
            : [
                { giverId: alicePid, recipientId: carolPid },
                { giverId: carolPid, recipientId: bobPid },
                { giverId: bobPid, recipientId: alicePid },
              ],
      };
    },
  };

  const handler = createApiHandler(() => new SecretSantaService(repo, matcher));

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Race Condition Test', budget: 30 },
          user: alice,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  const joinCode = created.exchange.joinCode as string;
  alicePid = created.participant.participantId;
  bobPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: bob })
      )
    ).body
  ).participant.participantId;
  carolPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: carol })
      )
    ).body
  ).participant.participantId;

  const [res1, res2] = await Promise.all([
    handler(makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })),
    handler(makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })),
  ]);

  const statuses = [res1.statusCode, res2.statusCode].sort();
  assert.deepEqual(statuses, [200, 409]);

  // First draw won and was NOT overwritten by the second concurrent call
  const aliceAssignment = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'GET',
          path: '/my-assignment',
          query: { exchangeId },
          user: alice,
        })
      )
    ).body
  );
  assert.equal(aliceAssignment.recipient.participantId, bobPid);
});

test('dropout rollback keeps participant ACTIVE and assignments intact when matcher returns 422', async () => {
  const repo = new InMemoryRepository();
  const alice = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bob = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  const carol = { sub: 'carol', email: 'carol@example.com', name: 'Carol' };
  const dave = { sub: 'dave', email: 'dave@example.com', name: 'Dave' };
  let alicePid = '';
  let bobPid = '';
  let carolPid = '';
  let davePid = '';

  const matcher: MatcherClient = {
    async generateAssignments(input) {
      if (input.mode === 'REDRAW_AFTER_DROPOUT') {
        throw new HttpError(
          422,
          'NO_VALID_ASSIGNMENT',
          'No valid Secret Santa assignment exists for the given constraints.'
        );
      }
      return {
        exchangeId: input.exchangeId,
        assignments: [
          { giverId: alicePid, recipientId: bobPid },
          { giverId: bobPid, recipientId: carolPid },
          { giverId: carolPid, recipientId: davePid },
          { giverId: davePid, recipientId: alicePid },
        ],
      };
    },
  };

  const handler = createApiHandler(() => new SecretSantaService(repo, matcher));

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Rollback Test', budget: 35 },
          user: alice,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  const joinCode = created.exchange.joinCode as string;
  alicePid = created.participant.participantId;
  bobPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: bob })
      )
    ).body
  ).participant.participantId;
  carolPid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: carol })
      )
    ).body
  ).participant.participantId;
  davePid = JSON.parse(
    (
      await handler(
        makeApiEvent({ method: 'POST', path: '/exchanges/join', body: { joinCode }, user: dave })
      )
    ).body
  ).participant.participantId;

  await handler(
    makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })
  );

  const dropoutRes = await handler(
    makeApiEvent({
      method: 'POST',
      path: '/dropout',
      body: { exchangeId, participantId: davePid },
      user: alice,
    })
  );
  assert.equal(dropoutRes.statusCode, 422);
  assert.equal(JSON.parse(dropoutRes.body).error.code, 'NO_VALID_ASSIGNMENT');

  // Verify Dave is STILL ACTIVE and assignments are completely intact!
  const daveRecord = await repo.getParticipantById(davePid);
  assert.equal(daveRecord?.status, 'ACTIVE');
  const exchangeRecord = await repo.getExchangeById(exchangeId);
  assert.equal(exchangeRecord?.status, 'DRAWN');
  const assignments = await repo.listAssignmentsByExchange(exchangeId);
  assert.equal(assignments.length, 4);

  // Dave can still retrieve his original assignment
  const daveAssignment = await handler(
    makeApiEvent({
      method: 'GET',
      path: '/my-assignment',
      query: { exchangeId },
      user: dave,
    })
  );
  assert.equal(daveAssignment.statusCode, 200);
  assert.equal(JSON.parse(daveAssignment.body).recipient.participantId, alicePid);
});

test('notifications are private, leak zero assignment data, and enforce ownership on mark-read', async () => {
  const repo = new InMemoryRepository();
  const alice = { sub: 'alice', email: 'alice@example.com', name: 'Alice' };
  const bob = { sub: 'bob', email: 'bob@example.com', name: 'Bob' };
  const eve = { sub: 'eve', email: 'eve@example.com', name: 'Eve' };
  let alicePid = '';
  let bobPid = '';

  const handler = createApiHandler(
    () =>
      new SecretSantaService(
        repo,
        new StubMatcherClient(() => [
          { giverId: alicePid, recipientId: bobPid },
          { giverId: bobPid, recipientId: alicePid },
        ])
      )
  );

  const created = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges',
          body: { name: 'Notif Privacy', budget: 20 },
          user: alice,
        })
      )
    ).body
  );
  const exchangeId = created.exchange.exchangeId as string;
  alicePid = created.participant.participantId;
  bobPid = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'POST',
          path: '/exchanges/join',
          body: { joinCode: created.exchange.joinCode },
          user: bob,
        })
      )
    ).body
  ).participant.participantId;

  await handler(
    makeApiEvent({ method: 'POST', path: '/draw', body: { exchangeId }, user: alice })
  );

  // Unauthenticated rejected
  const unauthRes = await handler(
    makeApiEvent({ method: 'GET', path: '/notifications', user: null })
  );
  assert.equal(unauthRes.statusCode, 401);

  const aliceNotifs = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'GET',
          path: '/notifications',
          query: { exchangeId },
          user: alice,
        })
      )
    ).body
  );
  assert.ok(aliceNotifs.notifications.length >= 2); // EXCHANGE_JOINED + DRAW_COMPLETED
  assert.equal(aliceNotifs.unreadCount, aliceNotifs.notifications.length);

  // DRAW_COMPLETED notification must never contain recipient participantId
  const drawNotif = aliceNotifs.notifications.find(
    (n: { type: string }) => n.type === 'DRAW_COMPLETED'
  );
  assert.ok(drawNotif);
  assert.equal(drawNotif.message.includes(bobPid), false);

  // Eve cannot mark Alice's notification read
  const eveRead = await handler(
    makeApiEvent({
      method: 'POST',
      path: `/notifications/${drawNotif.notificationId}/read`,
      user: eve,
    })
  );
  assert.equal(eveRead.statusCode, 403);

  // Alice can mark her notification read
  const aliceRead = await handler(
    makeApiEvent({
      method: 'POST',
      path: `/notifications/${drawNotif.notificationId}/read`,
      user: alice,
    })
  );
  assert.equal(aliceRead.statusCode, 200);
  const readBody = JSON.parse(aliceRead.body);
  assert.equal(readBody.notification.read, true);
  assert.ok(readBody.notification.readAt);

  // Unread count decrements
  const afterRead = JSON.parse(
    (
      await handler(
        makeApiEvent({
          method: 'GET',
          path: '/notifications',
          query: { exchangeId },
          user: alice,
        })
      )
    ).body
  );
  assert.equal(afterRead.unreadCount, aliceNotifs.unreadCount - 1);
});

test('DynamoRepository.updateExchangeStatus sends conditional status expression', async () => {
  const sentCommands: Array<{ input: Record<string, unknown> }> = [];
  const fakeDoc = {
    async send(cmd: { input: Record<string, unknown> }) {
      sentCommands.push(cmd);
      return {};
    },
  };

  const repo = new DynamoRepository(
    {
      exchangeTableName: 'ExchangeTable',
      participantTableName: 'ParticipantTable',
      wishlistTableName: 'WishlistTable',
      restrictionTableName: 'RestrictionTable',
      assignmentTableName: 'AssignmentTable',
      notificationTableName: 'NotificationTable',
    },
    fakeDoc as never
  );

  await repo.updateExchangeStatus('ex-1', 'DRAWN', '2026-12-19T10:00:00.000Z', 'OPEN');
  assert.equal(sentCommands.length, 1);
  assert.equal(
    sentCommands[0].input.ConditionExpression,
    'attribute_exists(exchangeId) AND #status = :expectedStatus'
  );
  const vals = sentCommands[0].input.ExpressionAttributeValues as Record<string, unknown>;
  assert.equal(vals[':expectedStatus'], 'OPEN');
  assert.equal(vals[':status'], 'DRAWN');
});

test('CORS headers never emit wildcard and echo only configured origins', () => {
  const previous = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://secretsanta.example.com, http://localhost:5173';
  try {
    const allowed = buildCorsHeaders('https://secretsanta.example.com');
    assert.equal(allowed['Access-Control-Allow-Origin'], 'https://secretsanta.example.com');
    assert.equal(allowed.Vary, 'Origin');
    assert.ok(allowed['Access-Control-Allow-Methods'].includes('PATCH'));
    assert.ok(allowed['Access-Control-Allow-Methods'].includes('DELETE'));

    const disallowed = buildCorsHeaders('https://evil.example.net');
    assert.equal(disallowed['Access-Control-Allow-Origin'], undefined);
  } finally {
    if (previous === undefined) {
      delete process.env.ALLOWED_ORIGINS;
    } else {
      process.env.ALLOWED_ORIGINS = previous;
    }
  }
});

test('LambdaMatcherClient invokes GenerateAssignmentsFunction with RequestResponse and validates direct response', async () => {
  const captured: Array<{ input: Record<string, unknown> }> = [];
  const fakeLambda = {
    async send(cmd: { input: Record<string, unknown> }) {
      captured.push(cmd);
      return {
        Payload: Buffer.from(
          JSON.stringify({
            exchangeId: 'ex-42',
            assignments: [
              { giverId: 'p1', recipientId: 'p2' },
              { giverId: 'p2', recipientId: 'p1' },
            ],
            metadata: { algorithmVersion: '1.0.0' },
          })
        ),
      };
    },
  };

  const client = new LambdaMatcherClient('GenerateAssignmentsFunction', fakeLambda as never);
  const res = await client.generateAssignments({
    exchangeId: 'ex-42',
    mode: 'INITIAL_DRAW',
    participants: [
      { participantId: 'p1', name: 'Alice' },
      { participantId: 'p2', name: 'Bob' },
    ],
    restrictions: [],
  });

  assert.equal(captured.length, 1);
  assert.equal(captured[0].input.FunctionName, 'GenerateAssignmentsFunction');
  assert.equal(captured[0].input.InvocationType, 'RequestResponse');
  assert.equal(res.exchangeId, 'ex-42');
  assert.equal(res.assignments.length, 2);
});

test('LambdaMatcherClient maps wrapped 422 error payload and rejects mismatched exchangeId', async () => {
  const errorLambda = {
    async send() {
      return {
        Payload: Buffer.from(
          JSON.stringify({
            statusCode: 422,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              error: {
                code: 'NO_VALID_ASSIGNMENT',
                message: 'No valid Secret Santa assignment exists for the given constraints.',
              },
            }),
          })
        ),
      };
    },
  };

  const errorClient = new LambdaMatcherClient('GenerateAssignmentsFunction', errorLambda as never);
  await assert.rejects(
    () =>
      errorClient.generateAssignments({
        exchangeId: 'ex-99',
        mode: 'INITIAL_DRAW',
        participants: [
          { participantId: 'p1', name: 'Alice' },
          { participantId: 'p2', name: 'Bob' },
        ],
        restrictions: [],
      }),
    (err: unknown) =>
      err instanceof HttpError && err.statusCode === 422 && err.code === 'NO_VALID_ASSIGNMENT'
  );

  const mismatchLambda = {
    async send() {
      return {
        Payload: Buffer.from(
          JSON.stringify({
            exchangeId: 'wrong-exchange',
            assignments: [],
          })
        ),
      };
    },
  };
  const mismatchClient = new LambdaMatcherClient(
    'GenerateAssignmentsFunction',
    mismatchLambda as never
  );
  await assert.rejects(
    () =>
      mismatchClient.generateAssignments({
        exchangeId: 'ex-99',
        mode: 'INITIAL_DRAW',
        participants: [],
        restrictions: [],
      }),
    (err: unknown) =>
      err instanceof HttpError && err.statusCode === 502 && err.code === 'INVALID_MATCHER_RESULT'
  );
});

test('LambdaMatcherClient fails cleanly when unconfigured or on unhandled FunctionError', async () => {
  const unconfigured = new LambdaMatcherClient('');
  await assert.rejects(
    () =>
      unconfigured.generateAssignments({
        exchangeId: 'ex-1',
        mode: 'INITIAL_DRAW',
        participants: [],
        restrictions: [],
      }),
    (err: unknown) =>
      err instanceof HttpError && err.statusCode === 500 && err.code === 'MATCHER_NOT_CONFIGURED'
  );

  const crashingLambda = {
    async send() {
      return {
        FunctionError: 'Unhandled',
        Payload: Buffer.from(JSON.stringify({ errorMessage: 'secret-participant-id leaked?' })),
      };
    },
  };
  const crashingClient = new LambdaMatcherClient(
    'GenerateAssignmentsFunction',
    crashingLambda as never
  );
  await assert.rejects(
    () =>
      crashingClient.generateAssignments({
        exchangeId: 'ex-1',
        mode: 'INITIAL_DRAW',
        participants: [],
        restrictions: [],
      }),
    (err: unknown) =>
      err instanceof HttpError &&
      err.statusCode === 502 &&
      err.code === 'MATCHER_INVOCATION_FAILED' &&
      !err.message.includes('secret-participant-id')
  );
});

test('DynamoRepository.replaceAssignmentsForExchange retries UnprocessedItems on BatchWriteCommand fallback', async () => {
  const sentBatchSizes: number[] = [];
  let simulatedThrottle = true;

  const fakeDoc = {
    async send(cmd: { constructor?: { name?: string }; input: Record<string, unknown> }) {
      const cmdName = cmd.constructor?.name;
      if (cmdName === 'QueryCommand') {
        return { Items: [] };
      }
      if (cmdName === 'BatchWriteCommand') {
        const requestItems = cmd.input.RequestItems as Record<string, unknown[]>;
        const batch = requestItems.AssignmentTable ?? [];
        sentBatchSizes.push(batch.length);
        if (simulatedThrottle && batch.length > 0) {
          simulatedThrottle = false;
          return {
            UnprocessedItems: {
              AssignmentTable: [batch[0]],
            },
          };
        }
        return { UnprocessedItems: {} };
      }
      throw new Error(`Unexpected command: ${cmdName}`);
    },
  };

  const repo = new DynamoRepository(
    {
      exchangeTableName: 'ExchangeTable',
      participantTableName: 'ParticipantTable',
      wishlistTableName: 'WishlistTable',
      restrictionTableName: 'RestrictionTable',
      assignmentTableName: 'AssignmentTable',
      notificationTableName: 'NotificationTable',
    },
    fakeDoc as never
  );

  // 101 assignments forces BatchWriteCommand fallback (> 100 TransactWriteItems limit)
  const assignments = Array.from({ length: 101 }, (_, i) => ({
    assignmentId: `a-${i}`,
    exchangeId: 'ex-big',
    giverId: `p-${i}`,
    recipientId: `p-${(i + 1) % 101}`,
    createdAt: '2026-12-19T10:00:00.000Z',
  }));

  await repo.replaceAssignmentsForExchange('ex-big', assignments);
  // Batches: 25 (1 throttled -> retried as 1), 25, 25, 25, 1
  assert.deepEqual(sentBatchSizes, [25, 1, 25, 25, 25, 1]);
});

test('returns 404 for unexpected nested sub-paths under /exchanges and /restrictions', async () => {
  const repo = new InMemoryRepository();
  const matcher = new StubMatcherClient(() => []);
  const handler = createApiHandler(() => new SecretSantaService(repo, matcher));

  const badExchangePath = await handler(
    makeApiEvent({ method: 'GET', path: '/exchanges/ex-1/extra' })
  );
  assert.equal(badExchangePath.statusCode, 404);
  assert.equal(JSON.parse(badExchangePath.body).error.code, 'ROUTE_NOT_FOUND');

  const badRestrictionPath = await handler(
    makeApiEvent({ method: 'DELETE', path: '/restrictions/r-1/extra' })
  );
  assert.equal(badRestrictionPath.statusCode, 404);
  assert.equal(JSON.parse(badRestrictionPath.body).error.code, 'ROUTE_NOT_FOUND');
});
