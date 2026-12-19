import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { DataRepository } from './repository.ts';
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

export interface DynamoTableConfig {
  exchangeTableName: string;
  participantTableName: string;
  wishlistTableName: string;
  restrictionTableName: string;
  assignmentTableName: string;
  notificationTableName: string;
  indexes?: {
    exchangeJoinCode?: string;
    participantExchange?: string;
    participantUser?: string;
    wishlistParticipant?: string;
    restrictionExchange?: string;
    restrictionGiver?: string;
    assignmentExchange?: string;
    assignmentGiver?: string;
    notificationUser?: string;
  };
}

export function loadTableConfigFromEnv(): DynamoTableConfig {
  const required = (name: string): string => {
    const val = process.env[name];
    if (!val) {
      throw new Error(`Missing required DynamoDB environment variable: ${name}`);
    }
    return val;
  };

  return {
    exchangeTableName: required('EXCHANGE_TABLE_NAME'),
    participantTableName: required('PARTICIPANT_TABLE_NAME'),
    wishlistTableName: required('WISHLIST_TABLE_NAME'),
    restrictionTableName: required('RESTRICTION_TABLE_NAME'),
    assignmentTableName: required('ASSIGNMENT_TABLE_NAME'),
    notificationTableName: required('NOTIFICATION_TABLE_NAME'),
    indexes: {
      exchangeJoinCode: process.env.EXCHANGE_JOIN_CODE_INDEX ?? 'exchangesByJoinCode',
      participantExchange: process.env.PARTICIPANT_EXCHANGE_INDEX ?? 'participantsByExchangeId',
      participantUser: process.env.PARTICIPANT_USER_INDEX ?? 'participantsByUserId',
      wishlistParticipant: process.env.WISHLIST_PARTICIPANT_INDEX ?? 'wishlistsByParticipantId',
      restrictionExchange: process.env.RESTRICTION_EXCHANGE_INDEX ?? 'restrictionsByExchangeId',
      restrictionGiver: process.env.RESTRICTION_GIVER_INDEX ?? 'restrictionsByGiverId',
      assignmentExchange: process.env.ASSIGNMENT_EXCHANGE_INDEX ?? 'assignmentsByExchangeId',
      assignmentGiver: process.env.ASSIGNMENT_GIVER_INDEX ?? 'assignmentsByGiverId',
      notificationUser: process.env.NOTIFICATION_USER_INDEX ?? 'notificationsByUserId',
    },
  };
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

export class DynamoRepository implements DataRepository {
  private readonly doc: DynamoDBDocumentClient;
  private readonly config: DynamoTableConfig;

  constructor(
    config = loadTableConfigFromEnv(),
    doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
      marshallOptions: { removeUndefinedValues: true },
    })
  ) {
    this.config = config;
    this.doc = doc;
  }

  private async queryAll<T>(params: {
    TableName: string;
    IndexName?: string;
    KeyConditionExpression: string;
    FilterExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues: Record<string, unknown>;
  }): Promise<T[]> {
    const items: T[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
      const response = await this.doc.send(
        new QueryCommand({
          ...params,
          ExclusiveStartKey: exclusiveStartKey,
        })
      );
      if (response.Items) {
        items.push(...(response.Items as T[]));
      }
      exclusiveStartKey = response.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);

    return items;
  }

  // Exchange
  async createExchange(exchange: Exchange): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.config.exchangeTableName,
        Item: exchange,
        ConditionExpression: 'attribute_not_exists(exchangeId)',
      })
    );
  }

  async getExchangeById(exchangeId: string): Promise<Exchange | null> {
    const res = await this.doc.send(
      new GetCommand({
        TableName: this.config.exchangeTableName,
        Key: { exchangeId },
      })
    );
    return (res.Item as Exchange | undefined) ?? null;
  }

  async getExchangeByJoinCode(joinCode: string): Promise<Exchange | null> {
    const items = await this.queryAll<Exchange>({
      TableName: this.config.exchangeTableName,
      IndexName: this.config.indexes?.exchangeJoinCode,
      KeyConditionExpression: 'joinCode = :joinCode',
      ExpressionAttributeValues: { ':joinCode': joinCode },
    });
    return items[0] ?? null;
  }

  async updateExchangeStatus(
    exchangeId: string,
    status: ExchangeStatus,
    updatedAt: string,
    expectedCurrentStatus?: ExchangeStatus
  ): Promise<void> {
    const expressionAttributeValues: Record<string, unknown> = {
      ':status': status,
      ':updatedAt': updatedAt,
    };

    let conditionExpression = 'attribute_exists(exchangeId)';
    if (expectedCurrentStatus) {
      conditionExpression = 'attribute_exists(exchangeId) AND #status = :expectedStatus';
      expressionAttributeValues[':expectedStatus'] = expectedCurrentStatus;
    }

    await this.doc.send(
      new UpdateCommand({
        TableName: this.config.exchangeTableName,
        Key: { exchangeId },
        UpdateExpression: 'SET #status = :status, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: expressionAttributeValues,
        ConditionExpression: conditionExpression,
      })
    );
  }

  async updateExchangeDetails(
    exchangeId: string,
    updates: { name?: string; budget?: number },
    updatedAt: string
  ): Promise<Exchange> {
    const setExpressions: string[] = ['updatedAt = :updatedAt'];
    const expressionAttributeNames: Record<string, string> = {
      '#status': 'status',
    };
    const expressionAttributeValues: Record<string, unknown> = {
      ':updatedAt': updatedAt,
      ':open': 'OPEN',
    };

    if (updates.name !== undefined) {
      setExpressions.push('#name = :name');
      expressionAttributeNames['#name'] = 'name';
      expressionAttributeValues[':name'] = updates.name;
    }

    if (updates.budget !== undefined) {
      setExpressions.push('budget = :budget');
      expressionAttributeValues[':budget'] = updates.budget;
    }

    const res = await this.doc.send(
      new UpdateCommand({
        TableName: this.config.exchangeTableName,
        Key: { exchangeId },
        UpdateExpression: `SET ${setExpressions.join(', ')}`,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        ConditionExpression: 'attribute_exists(exchangeId) AND #status = :open',
        ReturnValues: 'ALL_NEW',
      })
    );

    return res.Attributes as Exchange;
  }

  // Participant
  async createParticipant(participant: Participant): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.config.participantTableName,
        Item: participant,
        ConditionExpression: 'attribute_not_exists(participantId)',
      })
    );
  }

  async getParticipantById(participantId: string): Promise<Participant | null> {
    const res = await this.doc.send(
      new GetCommand({
        TableName: this.config.participantTableName,
        Key: { participantId },
      })
    );
    return (res.Item as Participant | undefined) ?? null;
  }

  async getParticipantByExchangeAndUser(
    exchangeId: string,
    userId: string
  ): Promise<Participant | null> {
    const items = await this.queryAll<Participant>({
      TableName: this.config.participantTableName,
      IndexName: this.config.indexes?.participantExchange,
      KeyConditionExpression: 'exchangeId = :exchangeId',
      FilterExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':exchangeId': exchangeId,
        ':userId': userId,
      },
    });
    return items[0] ?? null;
  }

  async listParticipantsByExchange(exchangeId: string): Promise<Participant[]> {
    return this.queryAll<Participant>({
      TableName: this.config.participantTableName,
      IndexName: this.config.indexes?.participantExchange,
      KeyConditionExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: { ':exchangeId': exchangeId },
    });
  }

  async listParticipantsByUser(userId: string): Promise<Participant[]> {
    return this.queryAll<Participant>({
      TableName: this.config.participantTableName,
      IndexName: this.config.indexes?.participantUser,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: { ':userId': userId },
    });
  }

  async updateParticipantStatus(participantId: string, status: ParticipantStatus): Promise<void> {
    await this.doc.send(
      new UpdateCommand({
        TableName: this.config.participantTableName,
        Key: { participantId },
        UpdateExpression: 'SET #status = :status',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':status': status },
        ConditionExpression: 'attribute_exists(participantId)',
      })
    );
  }

  // Wishlist
  async upsertWishlist(wishlist: Wishlist): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.config.wishlistTableName,
        Item: wishlist,
      })
    );
  }

  async getWishlistByParticipantAndExchange(
    participantId: string,
    exchangeId: string
  ): Promise<Wishlist | null> {
    const items = await this.queryAll<Wishlist>({
      TableName: this.config.wishlistTableName,
      IndexName: this.config.indexes?.wishlistParticipant,
      KeyConditionExpression: 'participantId = :participantId',
      FilterExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: {
        ':participantId': participantId,
        ':exchangeId': exchangeId,
      },
    });
    return items[0] ?? null;
  }

  // Restriction
  async createRestriction(restriction: Restriction): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.config.restrictionTableName,
        Item: restriction,
        ConditionExpression: 'attribute_not_exists(restrictionId)',
      })
    );
  }

  async getRestrictionById(restrictionId: string): Promise<Restriction | null> {
    const res = await this.doc.send(
      new GetCommand({
        TableName: this.config.restrictionTableName,
        Key: { restrictionId },
      })
    );
    return (res.Item as Restriction | undefined) ?? null;
  }

  async deleteRestriction(restrictionId: string): Promise<void> {
    await this.doc.send(
      new DeleteCommand({
        TableName: this.config.restrictionTableName,
        Key: { restrictionId },
        ConditionExpression: 'attribute_exists(restrictionId)',
      })
    );
  }

  async listRestrictionsByExchange(exchangeId: string): Promise<Restriction[]> {
    return this.queryAll<Restriction>({
      TableName: this.config.restrictionTableName,
      IndexName: this.config.indexes?.restrictionExchange,
      KeyConditionExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: { ':exchangeId': exchangeId },
    });
  }

  async listRestrictionsByGiver(exchangeId: string, giverId: string): Promise<Restriction[]> {
    return this.queryAll<Restriction>({
      TableName: this.config.restrictionTableName,
      IndexName: this.config.indexes?.restrictionGiver,
      KeyConditionExpression: 'giverId = :giverId',
      FilterExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: {
        ':giverId': giverId,
        ':exchangeId': exchangeId,
      },
    });
  }

  // Assignment
  async replaceAssignmentsForExchange(
    exchangeId: string,
    assignments: Assignment[]
  ): Promise<void> {
    const existing = await this.listAssignmentsByExchange(exchangeId);
    const totalOperations = existing.length + assignments.length;

    if (totalOperations === 0) {
      return;
    }

    // Use DynamoDB transactions when total items fit within the 100-item limit
    if (totalOperations <= 100) {
      const transactItems = [
        ...existing.map((oldItem) => ({
          Delete: {
            TableName: this.config.assignmentTableName,
            Key: { assignmentId: oldItem.assignmentId },
          },
        })),
        ...assignments.map((newItem) => ({
          Put: {
            TableName: this.config.assignmentTableName,
            Item: newItem,
          },
        })),
      ];

      await this.doc.send(
        new TransactWriteCommand({
          TransactItems: transactItems,
        })
      );
      return;
    }

    // Fallback to chunked BatchWrite for very large exchanges (> 50 participants)
    const deleteRequests = existing.map((oldItem) => ({
      DeleteRequest: { Key: { assignmentId: oldItem.assignmentId } },
    }));
    const putRequests = assignments.map((newItem) => ({
      PutRequest: { Item: newItem },
    }));

    for (const batch of chunk([...deleteRequests, ...putRequests], 25)) {
      let pending: typeof batch | undefined = batch;
      let attempt = 0;

      while (pending && pending.length > 0) {
        const response = await this.doc.send(
          new BatchWriteCommand({
            RequestItems: {
              [this.config.assignmentTableName]: pending,
            },
          })
        );

        const unprocessed = response.UnprocessedItems?.[this.config.assignmentTableName] as
          | typeof batch
          | undefined;

        if (!unprocessed || unprocessed.length === 0) {
          break;
        }

        attempt += 1;
        if (attempt > 5) {
          throw new Error(
            `DynamoDB BatchWriteCommand left ${unprocessed.length} unprocessed assignment items after retries.`
          );
        }

        await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** (attempt - 1)));
        pending = unprocessed;
      }
    }
  }

  async listAssignmentsByExchange(exchangeId: string): Promise<Assignment[]> {
    return this.queryAll<Assignment>({
      TableName: this.config.assignmentTableName,
      IndexName: this.config.indexes?.assignmentExchange,
      KeyConditionExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: { ':exchangeId': exchangeId },
    });
  }

  async getAssignmentByGiver(exchangeId: string, giverId: string): Promise<Assignment | null> {
    const items = await this.queryAll<Assignment>({
      TableName: this.config.assignmentTableName,
      IndexName: this.config.indexes?.assignmentGiver,
      KeyConditionExpression: 'giverId = :giverId',
      FilterExpression: 'exchangeId = :exchangeId',
      ExpressionAttributeValues: {
        ':giverId': giverId,
        ':exchangeId': exchangeId,
      },
    });
    return items[0] ?? null;
  }

  // Notification
  async createNotification(notification: Notification): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.config.notificationTableName,
        Item: notification,
        ConditionExpression: 'attribute_not_exists(notificationId)',
      })
    );
  }

  async getNotificationById(notificationId: string): Promise<Notification | null> {
    const res = await this.doc.send(
      new GetCommand({
        TableName: this.config.notificationTableName,
        Key: { notificationId },
      })
    );
    return (res.Item as Notification | undefined) ?? null;
  }

  async listNotificationsByUser(userId: string, exchangeId?: string): Promise<Notification[]> {
    const expressionAttributeValues: Record<string, unknown> = {
      ':userId': userId,
    };
    let filterExpression: string | undefined;

    if (exchangeId) {
      filterExpression = 'exchangeId = :exchangeId';
      expressionAttributeValues[':exchangeId'] = exchangeId;
    }

    const items = await this.queryAll<Notification>({
      TableName: this.config.notificationTableName,
      IndexName: this.config.indexes?.notificationUser,
      KeyConditionExpression: 'userId = :userId',
      FilterExpression: filterExpression,
      ExpressionAttributeValues: expressionAttributeValues,
    });

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markNotificationRead(
    notificationId: string,
    userId: string,
    readAt: string
  ): Promise<Notification> {
    const res = await this.doc.send(
      new UpdateCommand({
        TableName: this.config.notificationTableName,
        Key: { notificationId },
        UpdateExpression: 'SET #read = :read, readAt = :readAt',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: {
          ':read': true,
          ':readAt': readAt,
          ':userId': userId,
        },
        ConditionExpression: 'attribute_exists(notificationId) AND userId = :userId',
        ReturnValues: 'ALL_NEW',
      })
    );

    return res.Attributes as Notification;
  }
}
