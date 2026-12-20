import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { apiFunction } from '../functions/api/resource.ts';

/**
 * Amplify Gen 2 DynamoDB-backed data models for Secret Santa, Sorted.
 *
 * Security:
 * - Schema-level authorization restricts direct AppSync access to `apiFunction` only.
 * - `@aws-amplify/data-schema` extracts `allow.resource(...)` out of `schemaAuth` before
 *   checking that every model has at least one `@auth` rule, which causes `InvalidSchemaError`
 *   when `allow.resource(...)` is the sole schema rule.
 * - Pairing it with a zero-operation group rule (`allow.group('BackendApiOnly').to([])`)
 *   satisfies Amplify's schema validator while keeping every generated AppSync query,
 *   mutation, and subscription unconditionally denied (`$util.unauthorized()`).
 * - All participant, organizer, and assignment access control is enforced inside the
 *   API Gateway + Cognito-authorized Lambda layer (`DynamoRepository`), so sensitive data
 *   (such as the full assignment list or other participants' restrictions) is never exposed.
 */
const schema = a
  .schema({
    Exchange: a
      .model({
        exchangeId: a.id().required(),
        name: a.string().required(),
        budget: a.float().required(),
        organizerId: a.string().required(),
        joinCode: a.string().required(),
        status: a.string().required(),
        createdAt: a.string(),
        updatedAt: a.string(),
      })
      .identifier(['exchangeId'])
      .secondaryIndexes((index) => [
        index('joinCode').name('exchangesByJoinCode'),
        index('organizerId').name('exchangesByOrganizerId'),
      ]),

    Participant: a
      .model({
        participantId: a.id().required(),
        exchangeId: a.id().required(),
        userId: a.string().required(),
        name: a.string().required(),
        email: a.string().required(),
        status: a.string().required(),
        joinedAt: a.string(),
      })
      .identifier(['participantId'])
      .secondaryIndexes((index) => [
        index('exchangeId').name('participantsByExchangeId'),
        index('userId').name('participantsByUserId'),
      ]),

    Wishlist: a
      .model({
        wishlistId: a.id().required(),
        participantId: a.id().required(),
        exchangeId: a.id().required(),
        gifts: a.json().required(),
        updatedAt: a.string(),
      })
      .identifier(['wishlistId'])
      .secondaryIndexes((index) => [
        index('participantId').name('wishlistsByParticipantId'),
        index('exchangeId').name('wishlistsByExchangeId'),
      ]),

    Restriction: a
      .model({
        restrictionId: a.id().required(),
        exchangeId: a.id().required(),
        giverId: a.id().required(),
        forbiddenRecipientId: a.id().required(),
        createdAt: a.string(),
      })
      .identifier(['restrictionId'])
      .secondaryIndexes((index) => [
        index('exchangeId').name('restrictionsByExchangeId'),
        index('giverId').name('restrictionsByGiverId'),
      ]),

    Assignment: a
      .model({
        assignmentId: a.id().required(),
        exchangeId: a.id().required(),
        giverId: a.id().required(),
        recipientId: a.id().required(),
        createdAt: a.string(),
      })
      .identifier(['assignmentId'])
      .secondaryIndexes((index) => [
        index('exchangeId').name('assignmentsByExchangeId'),
        index('giverId').name('assignmentsByGiverId'),
      ]),

    Notification: a
      .model({
        notificationId: a.id().required(),
        userId: a.string().required(),
        exchangeId: a.id().required(),
        type: a.string().required(),
        title: a.string().required(),
        message: a.string().required(),
        read: a.boolean().required(),
        createdAt: a.string().required(),
        readAt: a.string(),
      })
      .identifier(['notificationId'])
      .secondaryIndexes((index) => [
        index('userId').name('notificationsByUserId'),
        index('exchangeId').name('notificationsByExchangeId'),
      ]),
  })
  .authorization((allow) => [
    allow.group('BackendApiOnly').to([]),
    allow.resource(apiFunction),
  ]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
