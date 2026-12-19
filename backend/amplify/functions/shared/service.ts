import { randomBytes, randomUUID } from 'node:crypto';
import { HttpError } from './http.ts';
import type { MatcherClient } from './matcherClient.ts';
import type { DataRepository } from './repository.ts';
import type {
  AddRestrictionInput,
  Assignment,
  AuthenticatedUser,
  CreateExchangeInput,
  DrawExchangeInput,
  DropoutInput,
  Exchange,
  GiftItem,
  JoinExchangeInput,
  MatcherAssignmentPair,
  MyAssignmentResponse,
  Participant,
  Restriction,
  UpsertWishlistInput,
  Wishlist,
} from './types.ts';

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateJoinCode(length = 6): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

function defaultDisplayName(user: AuthenticatedUser, preferredName?: string): string {
  const trimmed = preferredName?.trim();
  if (trimmed) return trimmed;
  if (user.name?.trim()) return user.name.trim();
  const localPart = user.email.split('@')[0]?.trim();
  return localPart || 'Participant';
}

function validateGifts(gifts: unknown): GiftItem[] {
  if (!Array.isArray(gifts)) {
    throw new HttpError(400, 'INVALID_GIFTS', '`gifts` must be an array.');
  }
  if (gifts.length > 50) {
    throw new HttpError(400, 'TOO_MANY_GIFTS', 'Wishlist cannot exceed 50 items.');
  }

  return gifts.map((item, idx) => {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (!trimmed) {
        throw new HttpError(400, 'INVALID_GIFT_ITEM', `Gift at index ${idx} cannot be empty.`);
      }
      return trimmed;
    }

    if (typeof item === 'object' && item !== null && 'title' in item) {
      const candidate = item as {
        title: unknown;
        notes?: unknown;
        url?: unknown;
        estimatedPrice?: unknown;
      };
      if (typeof candidate.title !== 'string' || !candidate.title.trim()) {
        throw new HttpError(
          400,
          'INVALID_GIFT_ITEM',
          `Gift object at index ${idx} must have a non-empty string title.`
        );
      }
      return {
        title: candidate.title.trim(),
        ...(typeof candidate.notes === 'string' && candidate.notes.trim()
          ? { notes: candidate.notes.trim() }
          : {}),
        ...(typeof candidate.url === 'string' && candidate.url.trim()
          ? { url: candidate.url.trim() }
          : {}),
        ...(typeof candidate.estimatedPrice === 'number' && Number.isFinite(candidate.estimatedPrice)
          ? { estimatedPrice: candidate.estimatedPrice }
          : {}),
      };
    }

    throw new HttpError(
      400,
      'INVALID_GIFT_ITEM',
      `Gift at index ${idx} must be a string or an object with a title.`
    );
  });
}

/**
 * Defense-in-depth validation of Member 3's matcher output before persisting to DynamoDB.
 * Ensures:
 * 1. Every active participant gives exactly 1 gift and receives exactly 1 gift.
 * 2. Nobody gets themselves.
 * 3. No restricted pair is assigned.
 */
export function validateMatcherAssignments(
  activeParticipants: Participant[],
  restrictions: Restriction[],
  pairs: MatcherAssignmentPair[]
): void {
  const activeIds = new Set(activeParticipants.map((p) => p.participantId));
  if (!Array.isArray(pairs) || pairs.length !== activeIds.size) {
    throw new HttpError(
      502,
      'INVALID_MATCHER_RESULT',
      `Expected ${activeIds.size} assignments, received ${Array.isArray(pairs) ? pairs.length : 0}.`
    );
  }

  const blockedSet = new Set(
    restrictions.map((r) => `${r.giverId}::${r.forbiddenRecipientId}`)
  );
  const giversSeen = new Set<string>();
  const recipientsSeen = new Set<string>();

  for (const pair of pairs) {
    if (!activeIds.has(pair.giverId) || !activeIds.has(pair.recipientId)) {
      throw new HttpError(
        502,
        'INVALID_MATCHER_RESULT',
        'Matcher returned a participant ID that is not an active member of this exchange.'
      );
    }
    if (pair.giverId === pair.recipientId) {
      throw new HttpError(
        502,
        'INVALID_MATCHER_RESULT',
        'Matcher assigned a participant to themselves.'
      );
    }
    if (blockedSet.has(`${pair.giverId}::${pair.recipientId}`)) {
      throw new HttpError(
        502,
        'INVALID_MATCHER_RESULT',
        'Matcher violated a participant restriction.'
      );
    }
    if (giversSeen.has(pair.giverId) || recipientsSeen.has(pair.recipientId)) {
      throw new HttpError(
        502,
        'INVALID_MATCHER_RESULT',
        'Matcher produced duplicate giver or recipient assignments.'
      );
    }
    giversSeen.add(pair.giverId);
    recipientsSeen.add(pair.recipientId);
  }
}

export class SecretSantaService {
  private readonly repo: DataRepository;
  private readonly matcher: MatcherClient;

  constructor(repo: DataRepository, matcher: MatcherClient) {
    this.repo = repo;
    this.matcher = matcher;
  }

  private async generateUniqueJoinCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateJoinCode(6);
      const existing = await this.repo.getExchangeByJoinCode(candidate);
      if (!existing) return candidate;
    }
    return generateJoinCode(8);
  }

  private async requireExchange(exchangeId: string): Promise<Exchange> {
    if (!exchangeId || typeof exchangeId !== 'string') {
      throw new HttpError(400, 'INVALID_EXCHANGE_ID', '`exchangeId` is required.');
    }
    const exchange = await this.repo.getExchangeById(exchangeId.trim());
    if (!exchange) {
      throw new HttpError(404, 'EXCHANGE_NOT_FOUND', 'Exchange not found.');
    }
    return exchange;
  }

  private async requireActiveMembership(exchangeId: string, userId: string): Promise<Participant> {
    const participant = await this.repo.getParticipantByExchangeAndUser(exchangeId, userId);
    if (!participant) {
      throw new HttpError(
        403,
        'NOT_A_PARTICIPANT',
        'You must be a participant of this exchange to access its data.'
      );
    }
    if (participant.status !== 'ACTIVE') {
      throw new HttpError(
        403,
        'PARTICIPANT_DROPPED_OUT',
        'You have dropped out of this exchange.'
      );
    }
    return participant;
  }

  async createExchange(user: AuthenticatedUser, input: CreateExchangeInput) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 100) {
      throw new HttpError(
        400,
        'INVALID_EXCHANGE_NAME',
        'Exchange `name` must be between 1 and 100 characters.'
      );
    }

    if (typeof input.budget !== 'number' || !Number.isFinite(input.budget) || input.budget <= 0) {
      throw new HttpError(400, 'INVALID_BUDGET', '`budget` must be a positive number.');
    }

    const now = new Date().toISOString();
    const exchange: Exchange = {
      exchangeId: randomUUID(),
      name,
      budget: Math.round(input.budget * 100) / 100,
      organizerId: user.userId,
      joinCode: await this.generateUniqueJoinCode(),
      status: 'OPEN',
      createdAt: now,
      updatedAt: now,
    };

    const organizerParticipant: Participant = {
      participantId: randomUUID(),
      exchangeId: exchange.exchangeId,
      userId: user.userId,
      name: defaultDisplayName(user, input.organizerName),
      email: user.email,
      status: 'ACTIVE',
      joinedAt: now,
    };

    await this.repo.createExchange(exchange);
    await this.repo.createParticipant(organizerParticipant);

    return {
      exchange,
      participant: organizerParticipant,
    };
  }

  async joinExchange(user: AuthenticatedUser, input: JoinExchangeInput) {
    const joinCode = typeof input.joinCode === 'string' ? input.joinCode.trim().toUpperCase() : '';
    if (!joinCode) {
      throw new HttpError(400, 'INVALID_JOIN_CODE', '`joinCode` is required.');
    }

    const exchange = await this.repo.getExchangeByJoinCode(joinCode);
    if (!exchange) {
      throw new HttpError(404, 'EXCHANGE_NOT_FOUND', 'No exchange found for that join code.');
    }

    const existing = await this.repo.getParticipantByExchangeAndUser(
      exchange.exchangeId,
      user.userId
    );
    if (existing) {
      if (existing.status === 'DROPPED_OUT') {
        throw new HttpError(
          409,
          'PARTICIPANT_DROPPED_OUT',
          'You previously dropped out of this exchange and cannot rejoin.'
        );
      }
      return {
        exchange,
        participant: existing,
        alreadyJoined: true,
      };
    }

    if (exchange.status !== 'OPEN') {
      throw new HttpError(
        409,
        'EXCHANGE_NOT_OPEN',
        'Cannot join an exchange after the Secret Santa draw has already occurred.'
      );
    }

    const participant: Participant = {
      participantId: randomUUID(),
      exchangeId: exchange.exchangeId,
      userId: user.userId,
      name: defaultDisplayName(user, input.name),
      email: user.email,
      status: 'ACTIVE',
      joinedAt: new Date().toISOString(),
    };

    await this.repo.createParticipant(participant);

    return {
      exchange,
      participant,
      alreadyJoined: false,
    };
  }

  async upsertWishlist(user: AuthenticatedUser, input: UpsertWishlistInput) {
    const exchange = await this.requireExchange(input.exchangeId);
    const participant = await this.requireActiveMembership(exchange.exchangeId, user.userId);
    const gifts = validateGifts(input.gifts);

    const existing = await this.repo.getWishlistByParticipantAndExchange(
      participant.participantId,
      exchange.exchangeId
    );

    const wishlist: Wishlist = {
      wishlistId: existing?.wishlistId ?? randomUUID(),
      participantId: participant.participantId,
      exchangeId: exchange.exchangeId,
      gifts,
      updatedAt: new Date().toISOString(),
    };

    await this.repo.upsertWishlist(wishlist);
    return { wishlist };
  }

  async addRestriction(user: AuthenticatedUser, input: AddRestrictionInput) {
    const exchange = await this.requireExchange(input.exchangeId);
    if (exchange.status !== 'OPEN') {
      throw new HttpError(
        409,
        'EXCHANGE_ALREADY_DRAWN',
        'Restrictions cannot be added after the draw has occurred.'
      );
    }

    const giver = await this.requireActiveMembership(exchange.exchangeId, user.userId);

    if (!input.forbiddenRecipientId || typeof input.forbiddenRecipientId !== 'string') {
      throw new HttpError(
        400,
        'INVALID_FORBIDDEN_RECIPIENT',
        '`forbiddenRecipientId` is required.'
      );
    }

    const targetId = input.forbiddenRecipientId.trim();
    if (targetId === giver.participantId) {
      throw new HttpError(
        400,
        'SELF_RESTRICTION_IMPLICIT',
        'Self-assignment is already prevented automatically.'
      );
    }

    const target = await this.repo.getParticipantById(targetId);
    if (!target || target.exchangeId !== exchange.exchangeId || target.status !== 'ACTIVE') {
      throw new HttpError(
        404,
        'TARGET_PARTICIPANT_NOT_FOUND',
        'Forbidden recipient must be an active participant in the same exchange.'
      );
    }

    const existingRestrictions = await this.repo.listRestrictionsByGiver(
      exchange.exchangeId,
      giver.participantId
    );
    const duplicate = existingRestrictions.find((r) => r.forbiddenRecipientId === targetId);
    if (duplicate) {
      return {
        restriction: duplicate,
        alreadyExists: true,
      };
    }

    const restriction: Restriction = {
      restrictionId: randomUUID(),
      exchangeId: exchange.exchangeId,
      giverId: giver.participantId,
      forbiddenRecipientId: targetId,
      createdAt: new Date().toISOString(),
    };

    await this.repo.createRestriction(restriction);
    return {
      restriction,
      alreadyExists: false,
    };
  }

  async drawExchange(user: AuthenticatedUser, input: DrawExchangeInput) {
    const exchange = await this.requireExchange(input.exchangeId);

    if (exchange.organizerId !== user.userId) {
      throw new HttpError(
        403,
        'FORBIDDEN_NOT_ORGANIZER',
        'Only the exchange organizer can initiate the Secret Santa draw.'
      );
    }

    if (exchange.status !== 'OPEN') {
      throw new HttpError(
        409,
        'EXCHANGE_ALREADY_DRAWN',
        'This exchange has already been drawn.'
      );
    }

    const allParticipants = await this.repo.listParticipantsByExchange(exchange.exchangeId);
    const activeParticipants = allParticipants.filter((p) => p.status === 'ACTIVE');

    if (activeParticipants.length < 2) {
      throw new HttpError(
        400,
        'INSUFFICIENT_PARTICIPANTS',
        'At least 2 active participants are required to run a draw.'
      );
    }

    const activeIds = new Set(activeParticipants.map((p) => p.participantId));
    const allRestrictions = await this.repo.listRestrictionsByExchange(exchange.exchangeId);
    const activeRestrictions = allRestrictions.filter(
      (r) => activeIds.has(r.giverId) && activeIds.has(r.forbiddenRecipientId)
    );

    const matcherResult = await this.matcher.generateAssignments({
      exchangeId: exchange.exchangeId,
      mode: 'INITIAL_DRAW',
      participants: activeParticipants.map((p) => ({
        participantId: p.participantId,
        name: p.name,
      })),
      restrictions: activeRestrictions.map((r) => ({
        giverId: r.giverId,
        forbiddenRecipientId: r.forbiddenRecipientId,
      })),
    });

    validateMatcherAssignments(activeParticipants, activeRestrictions, matcherResult.assignments);

    const now = new Date().toISOString();
    const assignmentRecords: Assignment[] = matcherResult.assignments.map((pair) => ({
      assignmentId: randomUUID(),
      exchangeId: exchange.exchangeId,
      giverId: pair.giverId,
      recipientId: pair.recipientId,
      createdAt: now,
    }));

    await this.repo.replaceAssignmentsForExchange(exchange.exchangeId, assignmentRecords);
    await this.repo.updateExchangeStatus(exchange.exchangeId, 'DRAWN', now);

    // Security: NEVER return assignment pairs in the draw response.
    return {
      message: 'Secret Santa draw completed successfully.',
      exchangeId: exchange.exchangeId,
      status: 'DRAWN' as const,
      participantCount: activeParticipants.length,
    };
  }

  async getMyAssignment(user: AuthenticatedUser, exchangeId: string): Promise<MyAssignmentResponse> {
    const exchange = await this.requireExchange(exchangeId);
    const giver = await this.requireActiveMembership(exchange.exchangeId, user.userId);

    if (exchange.status !== 'DRAWN') {
      throw new HttpError(
        409,
        'DRAW_NOT_COMPLETED',
        'Assignments are not available until the organizer completes the draw.'
      );
    }

    const assignment = await this.repo.getAssignmentByGiver(
      exchange.exchangeId,
      giver.participantId
    );
    if (!assignment) {
      throw new HttpError(
        404,
        'ASSIGNMENT_NOT_FOUND',
        'No assignment was found for your participant record.'
      );
    }

    const recipient = await this.repo.getParticipantById(assignment.recipientId);
    if (!recipient || recipient.exchangeId !== exchange.exchangeId) {
      throw new HttpError(404, 'RECIPIENT_NOT_FOUND', 'Assigned recipient could not be found.');
    }

    const recipientWishlist = await this.repo.getWishlistByParticipantAndExchange(
      recipient.participantId,
      exchange.exchangeId
    );

    return {
      exchangeId: exchange.exchangeId,
      exchangeName: exchange.name,
      budget: exchange.budget,
      status: exchange.status,
      giver: {
        participantId: giver.participantId,
        name: giver.name,
      },
      recipient: {
        participantId: recipient.participantId,
        name: recipient.name,
      },
      recipientWishlist: recipientWishlist?.gifts ?? [],
    };
  }

  async handleDropout(user: AuthenticatedUser, input: DropoutInput) {
    const exchange = await this.requireExchange(input.exchangeId);
    const isOrganizer = exchange.organizerId === user.userId;

    let target: Participant | null = null;
    if (input.participantId && input.participantId.trim().length > 0) {
      const requestedTarget = await this.repo.getParticipantById(input.participantId.trim());
      if (!requestedTarget || requestedTarget.exchangeId !== exchange.exchangeId) {
        throw new HttpError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found in exchange.');
      }
      if (requestedTarget.userId !== user.userId && !isOrganizer) {
        throw new HttpError(
          403,
          'FORBIDDEN_DROPOUT',
          'Only the organizer can drop out another participant.'
        );
      }
      target = requestedTarget;
    } else {
      target = await this.repo.getParticipantByExchangeAndUser(exchange.exchangeId, user.userId);
      if (!target) {
        throw new HttpError(
          403,
          'NOT_A_PARTICIPANT',
          'You are not a participant in this exchange.'
        );
      }
    }

    if (target.status === 'DROPPED_OUT') {
      throw new HttpError(409, 'ALREADY_DROPPED_OUT', 'Participant has already dropped out.');
    }

    await this.repo.updateParticipantStatus(target.participantId, 'DROPPED_OUT');

    if (exchange.status === 'OPEN') {
      return {
        message: 'Participant dropped out successfully.',
        exchangeId: exchange.exchangeId,
        droppedOutParticipantId: target.participantId,
        status: exchange.status,
        redrawn: false,
      };
    }

    const allParticipants = await this.repo.listParticipantsByExchange(exchange.exchangeId);
    const remainingActive = allParticipants.filter((p) => p.status === 'ACTIVE');
    const now = new Date().toISOString();

    if (remainingActive.length < 2) {
      await this.repo.replaceAssignmentsForExchange(exchange.exchangeId, []);
      await this.repo.updateExchangeStatus(exchange.exchangeId, 'OPEN', now);
      return {
        message:
          'Participant dropped out; fewer than 2 active participants remain, so assignments were cleared and exchange reopened.',
        exchangeId: exchange.exchangeId,
        droppedOutParticipantId: target.participantId,
        status: 'OPEN' as const,
        redrawn: false,
      };
    }

    const activeIds = new Set(remainingActive.map((p) => p.participantId));
    const allRestrictions = await this.repo.listRestrictionsByExchange(exchange.exchangeId);
    const activeRestrictions = allRestrictions.filter(
      (r) => activeIds.has(r.giverId) && activeIds.has(r.forbiddenRecipientId)
    );
    const existingAssignments = await this.repo.listAssignmentsByExchange(exchange.exchangeId);

    const matcherResult = await this.matcher.generateAssignments({
      exchangeId: exchange.exchangeId,
      mode: 'REDRAW_AFTER_DROPOUT',
      participants: remainingActive.map((p) => ({
        participantId: p.participantId,
        name: p.name,
      })),
      restrictions: activeRestrictions.map((r) => ({
        giverId: r.giverId,
        forbiddenRecipientId: r.forbiddenRecipientId,
      })),
      droppedOutParticipantId: target.participantId,
      existingAssignments: existingAssignments.map((a) => ({
        giverId: a.giverId,
        recipientId: a.recipientId,
      })),
    });

    validateMatcherAssignments(remainingActive, activeRestrictions, matcherResult.assignments);

    const replacementAssignments: Assignment[] = matcherResult.assignments.map((pair) => ({
      assignmentId: randomUUID(),
      exchangeId: exchange.exchangeId,
      giverId: pair.giverId,
      recipientId: pair.recipientId,
      createdAt: now,
    }));

    await this.repo.replaceAssignmentsForExchange(exchange.exchangeId, replacementAssignments);
    await this.repo.updateExchangeStatus(exchange.exchangeId, 'DRAWN', now);

    // Security: NEVER expose other participants' assignments in dropout response.
    return {
      message: 'Participant dropped out and valid assignments were regenerated.',
      exchangeId: exchange.exchangeId,
      droppedOutParticipantId: target.participantId,
      status: 'DRAWN' as const,
      redrawn: true,
    };
  }

  /**
   * Helper for Member 1's frontend dashboard: lists exchanges the caller belongs to.
   */
  async listMyExchanges(user: AuthenticatedUser) {
    const memberships = await this.repo.listParticipantsByUser(user.userId);
    const results = await Promise.all(
      memberships.map(async (participant) => {
        const exchange = await this.repo.getExchangeById(participant.exchangeId);
        if (!exchange) return null;
        return {
          exchange,
          participant,
          isOrganizer: exchange.organizerId === user.userId,
        };
      })
    );

    return {
      exchanges: results.filter((item): item is NonNullable<typeof item> => item !== null),
    };
  }

  /**
   * Helper for Member 1's exchange detail view.
   * Strictly scopes sensitive data:
   * - Validates participant membership.
   * - Returns participant names & statuses without exposing other members' emails.
   * - Returns ONLY the caller's own wishlist and own restrictions.
   * - Never returns assignments.
   */
  async getExchangeDetails(user: AuthenticatedUser, exchangeId: string) {
    const exchange = await this.requireExchange(exchangeId);
    const currentParticipant = await this.repo.getParticipantByExchangeAndUser(
      exchange.exchangeId,
      user.userId
    );
    if (!currentParticipant) {
      throw new HttpError(
        403,
        'NOT_A_PARTICIPANT',
        'You must be a participant of this exchange to view its details.'
      );
    }

    const [participants, myWishlist, myRestrictions] = await Promise.all([
      this.repo.listParticipantsByExchange(exchange.exchangeId),
      this.repo.getWishlistByParticipantAndExchange(
        currentParticipant.participantId,
        exchange.exchangeId
      ),
      this.repo.listRestrictionsByGiver(exchange.exchangeId, currentParticipant.participantId),
    ]);

    return {
      exchange,
      isOrganizer: exchange.organizerId === user.userId,
      currentParticipant,
      participants: participants.map((p) => ({
        participantId: p.participantId,
        name: p.name,
        status: p.status,
        joinedAt: p.joinedAt,
      })),
      myWishlist: myWishlist?.gifts ?? [],
      myRestrictions: myRestrictions.map((r) => ({
        restrictionId: r.restrictionId,
        forbiddenRecipientId: r.forbiddenRecipientId,
      })),
    };
  }
}
