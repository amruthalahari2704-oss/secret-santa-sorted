import type { MatcherInvokeRequest, MatcherInvokeResponse } from '../shared/types.ts';

/**
 * PLACEHOLDER LAMBDA FOR MEMBER 3 (Secret Santa Matching Algorithm)
 *
 * Member 2 intentionally did NOT implement a competing matching algorithm here.
 * Member 3 should replace the body of `handler` with their matching algorithm
 * while preserving the exact `MatcherInvokeRequest` -> `MatcherInvokeResponse` contract.
 *
 * Input (`MatcherInvokeRequest`):
 * {
 *   "exchangeId": "uuid",
 *   "mode": "INITIAL_DRAW" | "REDRAW_AFTER_DROPOUT",
 *   "participants": [{ "participantId": "p1", "name": "Alice" }, ...],
 *   "restrictions": [{ "giverId": "p1", "forbiddenRecipientId": "p2" }, ...],
 *   "droppedOutParticipantId": "p3",          // present on REDRAW_AFTER_DROPOUT
 *   "existingAssignments": [{ "giverId": "p1", "recipientId": "p2" }, ...]
 * }
 *
 * Expected Output (`MatcherInvokeResponse`):
 * {
 *   "exchangeId": "uuid",
 *   "assignments": [{ "giverId": "p1", "recipientId": "p4" }, ...]
 * }
 *
 * Constraints enforced by Member 2's API service before saving:
 * - Every active participant appears exactly once as giverId and once as recipientId.
 * - giverId !== recipientId.
 * - No (giverId, recipientId) pair violates restrictions.
 */
export const handler = async (
  event: MatcherInvokeRequest
): Promise<MatcherInvokeResponse> => {
  if (!event || !event.exchangeId || !Array.isArray(event.participants)) {
    throw new Error('INVALID_MATCHER_INPUT: exchangeId and participants array are required.');
  }

  throw new Error(
    `MATCHER_NOT_IMPLEMENTED: Placeholder for Member 3 matching algorithm (received ${event.participants.length} participants for exchange ${event.exchangeId}, mode=${event.mode}).`
  );
};
