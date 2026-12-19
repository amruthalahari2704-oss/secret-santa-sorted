export type ExchangeStatus = 'OPEN' | 'DRAWN' | 'COMPLETED';
export type ParticipantStatus = 'ACTIVE' | 'DROPPED_OUT';
export type NotificationType =
  | 'EXCHANGE_JOINED'
  | 'DRAW_COMPLETED'
  | 'ASSIGNMENT_UPDATED'
  | 'PARTICIPANT_DROPPED_OUT'
  | 'BUDGET_UPDATED'
  | 'EXCHANGE_UPDATED';

export interface Exchange {
  exchangeId: string;
  name: string;
  budget: number;
  organizerId: string;
  joinCode: string;
  status: ExchangeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Participant {
  participantId: string;
  exchangeId: string;
  userId: string;
  name: string;
  email: string;
  status: ParticipantStatus;
  joinedAt: string;
}

export type GiftItem =
  | string
  | {
      title: string;
      notes?: string;
      url?: string;
      estimatedPrice?: number;
    };

export interface Wishlist {
  wishlistId: string;
  participantId: string;
  exchangeId: string;
  gifts: GiftItem[];
  updatedAt: string;
}

export interface Restriction {
  restrictionId: string;
  exchangeId: string;
  giverId: string;
  forbiddenRecipientId: string;
  createdAt: string;
}

export interface Assignment {
  assignmentId: string;
  exchangeId: string;
  giverId: string;
  recipientId: string;
  createdAt: string;
}

export interface Notification {
  notificationId: string;
  userId: string;
  exchangeId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  readAt?: string;
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  name?: string;
}

export type MatcherMode = 'INITIAL_DRAW' | 'REDRAW_AFTER_DROPOUT';

export interface MatcherParticipantInput {
  participantId: string;
  name: string;
}

export interface MatcherRestrictionInput {
  giverId: string;
  forbiddenRecipientId: string;
}

export interface MatcherAssignmentPair {
  giverId: string;
  recipientId: string;
}

export interface MatcherInvokeRequest {
  exchangeId: string;
  mode: MatcherMode;
  participants: MatcherParticipantInput[];
  restrictions: MatcherRestrictionInput[];
  droppedOutParticipantId?: string;
  existingAssignments?: MatcherAssignmentPair[];
}

export interface MatcherInvokeResponse {
  exchangeId: string;
  assignments: MatcherAssignmentPair[];
  metadata?: {
    algorithmVersion?: string;
    preservedCount?: number;
  };
}

export interface CreateExchangeInput {
  name: string;
  budget: number;
  organizerName?: string;
}

export interface UpdateExchangeInput {
  name?: string;
  budget?: number;
}

export interface JoinExchangeInput {
  joinCode: string;
  name?: string;
}

export interface UpsertWishlistInput {
  exchangeId: string;
  gifts: GiftItem[];
}

export interface AddRestrictionInput {
  exchangeId: string;
  forbiddenRecipientId: string;
}

export interface DrawExchangeInput {
  exchangeId: string;
}

export interface DropoutInput {
  exchangeId: string;
  participantId?: string;
}

export interface MyAssignmentResponse {
  exchangeId: string;
  exchangeName: string;
  budget: number;
  status: ExchangeStatus;
  giver: {
    participantId: string;
    name: string;
  };
  recipient: {
    participantId: string;
    name: string;
  };
  recipientWishlist: GiftItem[];
}
