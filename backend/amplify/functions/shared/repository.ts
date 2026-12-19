import type {
  Assignment,
  Exchange,
  ExchangeStatus,
  Notification,
  Participant,
  ParticipantStatus,
  Restriction,
  Wishlist,
} from './types.ts';

/**
 * Persistence abstraction decoupling business logic from DynamoDB.
 * Enables seamless execution against AWS DynamoDB in Lambda and an
 * in-memory store during local tests/development.
 */
export interface DataRepository {
  // Exchange
  createExchange(exchange: Exchange): Promise<void>;
  getExchangeById(exchangeId: string): Promise<Exchange | null>;
  getExchangeByJoinCode(joinCode: string): Promise<Exchange | null>;
  updateExchangeStatus(
    exchangeId: string,
    status: ExchangeStatus,
    updatedAt: string,
    expectedCurrentStatus?: ExchangeStatus
  ): Promise<void>;
  updateExchangeDetails(
    exchangeId: string,
    updates: { name?: string; budget?: number },
    updatedAt: string
  ): Promise<Exchange>;

  // Participant
  createParticipant(participant: Participant): Promise<void>;
  getParticipantById(participantId: string): Promise<Participant | null>;
  getParticipantByExchangeAndUser(exchangeId: string, userId: string): Promise<Participant | null>;
  listParticipantsByExchange(exchangeId: string): Promise<Participant[]>;
  listParticipantsByUser(userId: string): Promise<Participant[]>;
  updateParticipantStatus(participantId: string, status: ParticipantStatus): Promise<void>;

  // Wishlist
  upsertWishlist(wishlist: Wishlist): Promise<void>;
  getWishlistByParticipantAndExchange(
    participantId: string,
    exchangeId: string
  ): Promise<Wishlist | null>;

  // Restriction
  createRestriction(restriction: Restriction): Promise<void>;
  getRestrictionById(restrictionId: string): Promise<Restriction | null>;
  deleteRestriction(restrictionId: string): Promise<void>;
  listRestrictionsByExchange(exchangeId: string): Promise<Restriction[]>;
  listRestrictionsByGiver(exchangeId: string, giverId: string): Promise<Restriction[]>;

  // Assignment
  replaceAssignmentsForExchange(exchangeId: string, assignments: Assignment[]): Promise<void>;
  listAssignmentsByExchange(exchangeId: string): Promise<Assignment[]>;
  getAssignmentByGiver(exchangeId: string, giverId: string): Promise<Assignment | null>;

  // Notification
  createNotification(notification: Notification): Promise<void>;
  getNotificationById(notificationId: string): Promise<Notification | null>;
  listNotificationsByUser(userId: string, exchangeId?: string): Promise<Notification[]>;
  markNotificationRead(
    notificationId: string,
    userId: string,
    readAt: string
  ): Promise<Notification>;
}
