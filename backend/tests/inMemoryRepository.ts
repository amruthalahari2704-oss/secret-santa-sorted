import type { DataRepository } from '../amplify/functions/shared/repository.ts';
import type {
  Assignment,
  Exchange,
  ExchangeStatus,
  Participant,
  ParticipantStatus,
  Restriction,
  Wishlist,
} from '../amplify/functions/shared/types.ts';

/**
 * In-memory DataRepository for fast, zero-AWS-cost local testing.
 */
export class InMemoryRepository implements DataRepository {
  public readonly exchanges = new Map<string, Exchange>();
  public readonly participants = new Map<string, Participant>();
  public readonly wishlists = new Map<string, Wishlist>();
  public readonly restrictions = new Map<string, Restriction>();
  public readonly assignments = new Map<string, Assignment>();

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
    updatedAt: string
  ): Promise<void> {
    const exchange = this.exchanges.get(exchangeId);
    if (!exchange) {
      throw new Error(`Exchange ${exchangeId} not found`);
    }
    this.exchanges.set(exchangeId, { ...exchange, status, updatedAt });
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
}
