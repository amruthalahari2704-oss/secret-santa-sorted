import type { DataRepository } from '../amplify/functions/shared/repository.ts';
import type {
  Assignment,
  Exchange,
  ExchangeStatus,
  Notification,
  Participant,
  ParticipantStatus,
  Restriction,
  Wishlist,
} from '../amplify/functions/shared/types.ts';

function conditionalCheckError(message: string): Error {
  const err = new Error(message);
  err.name = 'ConditionalCheckFailedException';
  return err;
}

/**
 * In-memory DataRepository for fast, zero-AWS-cost local testing.
 */
export class InMemoryRepository implements DataRepository {
  public readonly exchanges = new Map<string, Exchange>();
  public readonly participants = new Map<string, Participant>();
  public readonly wishlists = new Map<string, Wishlist>();
  public readonly restrictions = new Map<string, Restriction>();
  public readonly assignments = new Map<string, Assignment>();
  public readonly notifications = new Map<string, Notification>();

  async createExchange(exchange: Exchange): Promise<void> {
    if (this.exchanges.has(exchange.exchangeId)) {
      throw new Error(`Exchange ${exchange.exchangeId} already exists`);
    }
    this.exchanges.set(exchange.exchangeId, structuredClone(exchange));
  }

  async getExchangeById(exchangeId: string): Promise<Exchange | null> {
    const item = this.exchanges.get(exchangeId);
    return item ? structuredClone(item) : null;
  }

  async getExchangeByJoinCode(joinCode: string): Promise<Exchange | null> {
    for (const exchange of this.exchanges.values()) {
      if (exchange.joinCode === joinCode) {
        return structuredClone(exchange);
      }
    }
    return null;
  }

  async updateExchangeStatus(
    exchangeId: string,
    status: ExchangeStatus,
    updatedAt: string,
    expectedCurrentStatus?: ExchangeStatus
  ): Promise<void> {
    const exchange = this.exchanges.get(exchangeId);
    if (!exchange) {
      throw conditionalCheckError(`Exchange ${exchangeId} not found`);
    }
    if (expectedCurrentStatus && exchange.status !== expectedCurrentStatus) {
      throw conditionalCheckError(
        `Expected exchange ${exchangeId} status ${expectedCurrentStatus}, found ${exchange.status}`
      );
    }
    this.exchanges.set(exchangeId, { ...exchange, status, updatedAt });
  }

  async updateExchangeDetails(
    exchangeId: string,
    updates: { name?: string; budget?: number },
    updatedAt: string
  ): Promise<Exchange> {
    const exchange = this.exchanges.get(exchangeId);
    if (!exchange || exchange.status !== 'OPEN') {
      throw conditionalCheckError(`Exchange ${exchangeId} is not OPEN`);
    }
    const next: Exchange = {
      ...exchange,
      ...(updates.name !== undefined ? { name: updates.name } : {}),
      ...(updates.budget !== undefined ? { budget: updates.budget } : {}),
      updatedAt,
    };
    this.exchanges.set(exchangeId, next);
    return structuredClone(next);
  }

  async createParticipant(participant: Participant): Promise<void> {
    if (this.participants.has(participant.participantId)) {
      throw new Error(`Participant ${participant.participantId} already exists`);
    }
    this.participants.set(participant.participantId, structuredClone(participant));
  }

  async getParticipantById(participantId: string): Promise<Participant | null> {
    const item = this.participants.get(participantId);
    return item ? structuredClone(item) : null;
  }

  async getParticipantByExchangeAndUser(
    exchangeId: string,
    userId: string
  ): Promise<Participant | null> {
    for (const participant of this.participants.values()) {
      if (participant.exchangeId === exchangeId && participant.userId === userId) {
        return structuredClone(participant);
      }
    }
    return null;
  }

  async listParticipantsByExchange(exchangeId: string): Promise<Participant[]> {
    return Array.from(this.participants.values())
      .filter((p) => p.exchangeId === exchangeId)
      .map((p) => structuredClone(p));
  }

  async listParticipantsByUser(userId: string): Promise<Participant[]> {
    return Array.from(this.participants.values())
      .filter((p) => p.userId === userId)
      .map((p) => structuredClone(p));
  }

  async updateParticipantStatus(participantId: string, status: ParticipantStatus): Promise<void> {
    const participant = this.participants.get(participantId);
    if (!participant) {
      throw new Error(`Participant ${participantId} not found`);
    }
    this.participants.set(participantId, { ...participant, status });
  }

  async upsertWishlist(wishlist: Wishlist): Promise<void> {
    this.wishlists.set(wishlist.wishlistId, structuredClone(wishlist));
  }

  async getWishlistByParticipantAndExchange(
    participantId: string,
    exchangeId: string
  ): Promise<Wishlist | null> {
    for (const wishlist of this.wishlists.values()) {
      if (wishlist.participantId === participantId && wishlist.exchangeId === exchangeId) {
        return structuredClone(wishlist);
      }
    }
    return null;
  }

  async createRestriction(restriction: Restriction): Promise<void> {
    if (this.restrictions.has(restriction.restrictionId)) {
      throw new Error(`Restriction ${restriction.restrictionId} already exists`);
    }
    this.restrictions.set(restriction.restrictionId, structuredClone(restriction));
  }

  async getRestrictionById(restrictionId: string): Promise<Restriction | null> {
    const item = this.restrictions.get(restrictionId);
    return item ? structuredClone(item) : null;
  }

  async deleteRestriction(restrictionId: string): Promise<void> {
    if (!this.restrictions.has(restrictionId)) {
      throw conditionalCheckError(`Restriction ${restrictionId} not found`);
    }
    this.restrictions.delete(restrictionId);
  }

  async listRestrictionsByExchange(exchangeId: string): Promise<Restriction[]> {
    return Array.from(this.restrictions.values())
      .filter((r) => r.exchangeId === exchangeId)
      .map((r) => structuredClone(r));
  }

  async listRestrictionsByGiver(exchangeId: string, giverId: string): Promise<Restriction[]> {
    return Array.from(this.restrictions.values())
      .filter((r) => r.exchangeId === exchangeId && r.giverId === giverId)
      .map((r) => structuredClone(r));
  }

  async replaceAssignmentsForExchange(
    exchangeId: string,
    assignments: Assignment[]
  ): Promise<void> {
    for (const [id, existing] of this.assignments.entries()) {
      if (existing.exchangeId === exchangeId) {
        this.assignments.delete(id);
      }
    }
    for (const assignment of assignments) {
      this.assignments.set(assignment.assignmentId, structuredClone(assignment));
    }
  }

  async listAssignmentsByExchange(exchangeId: string): Promise<Assignment[]> {
    return Array.from(this.assignments.values())
      .filter((a) => a.exchangeId === exchangeId)
      .map((a) => structuredClone(a));
  }

  async getAssignmentByGiver(exchangeId: string, giverId: string): Promise<Assignment | null> {
    for (const assignment of this.assignments.values()) {
      if (assignment.exchangeId === exchangeId && assignment.giverId === giverId) {
        return structuredClone(assignment);
      }
    }
    return null;
  }

  async createNotification(notification: Notification): Promise<void> {
    if (this.notifications.has(notification.notificationId)) {
      throw conditionalCheckError(`Notification ${notification.notificationId} already exists`);
    }
    this.notifications.set(notification.notificationId, structuredClone(notification));
  }

  async getNotificationById(notificationId: string): Promise<Notification | null> {
    const item = this.notifications.get(notificationId);
    return item ? structuredClone(item) : null;
  }

  async listNotificationsByUser(userId: string, exchangeId?: string): Promise<Notification[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.userId === userId && (!exchangeId || n.exchangeId === exchangeId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((n) => structuredClone(n));
  }

  async markNotificationRead(
    notificationId: string,
    userId: string,
    readAt: string
  ): Promise<Notification> {
    const existing = this.notifications.get(notificationId);
    if (!existing || existing.userId !== userId) {
      throw conditionalCheckError(`Notification ${notificationId} not owned by user`);
    }
    const updated: Notification = { ...existing, read: true, readAt };
    this.notifications.set(notificationId, updated);
    return structuredClone(updated);
  }
}
