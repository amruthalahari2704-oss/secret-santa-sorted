import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthenticatedUser } from '../shared/auth.ts';
import { DynamoRepository } from '../shared/dynamoRepository.ts';
import {
  buildCorsHeaders,
  errorResponse,
  HttpError,
  jsonResponse,
  parseJsonBody,
} from '../shared/http.ts';
import { LambdaMatcherClient } from '../shared/matcherClient.ts';
import { SecretSantaService } from '../shared/service.ts';
import type {
  AddRestrictionInput,
  CreateExchangeInput,
  DrawExchangeInput,
  DropoutInput,
  JoinExchangeInput,
  UpdateExchangeInput,
  UpsertWishlistInput,
} from '../shared/types.ts';

let cachedService: SecretSantaService | undefined;

function getDefaultService(): SecretSantaService {
  if (!cachedService) {
    const repo = new DynamoRepository();
    const matcher = new LambdaMatcherClient(process.env.MATCHER_FUNCTION_NAME ?? '');
    cachedService = new SecretSantaService(repo, matcher);
  }
  return cachedService;
}

function normalizePath(path: string): string {
  const cleaned = path.replace(/\/+$/, '');
  return cleaned || '/';
}

function getRequestOrigin(event: APIGatewayProxyEvent): string | undefined {
  const headers = event.headers ?? {};
  return headers.origin ?? headers.Origin;
}

/**
 * Creates a reusable API Gateway Lambda handler with injectable service dependencies.
 * Useful both in production AWS Lambda and in local unit/HTTP tests.
 */
export function createApiHandler(serviceFactory: () => SecretSantaService = getDefaultService) {
  return async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
    const method = (event.httpMethod ?? 'GET').toUpperCase();
    const requestOrigin = getRequestOrigin(event);

    if (method === 'OPTIONS') {
      return { statusCode: 204, headers: buildCorsHeaders(requestOrigin), body: '' };
    }

    try {
      const user = getAuthenticatedUser(event);
      const service = serviceFactory();
      const rawPath = event.resource || event.path || '/';
      const path = normalizePath(rawPath);

      if (method === 'POST' && path === '/exchanges') {
        const body = parseJsonBody<CreateExchangeInput>(event.body);
        const result = await service.createExchange(user, body);
        return jsonResponse(201, result, requestOrigin);
      }

      if (method === 'POST' && path === '/exchanges/join') {
        const body = parseJsonBody<JoinExchangeInput>(event.body);
        const result = await service.joinExchange(user, body);
        return jsonResponse(result.alreadyJoined ? 200 : 201, result, requestOrigin);
      }

      if (method === 'GET' && path === '/exchanges') {
        const result = await service.listMyExchanges(user);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'GET' && (path === '/exchanges/{exchangeId}' || /^\/exchanges\/[^/]+$/.test(path))) {
        const exchangeId =
          event.pathParameters?.exchangeId ?? path.replace(/^\/exchanges\//, '').split('/')[0];
        const result = await service.getExchangeDetails(user, exchangeId);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'PATCH' && (path === '/exchanges/{exchangeId}' || /^\/exchanges\/[^/]+$/.test(path))) {
        const exchangeId =
          event.pathParameters?.exchangeId ?? path.replace(/^\/exchanges\//, '').split('/')[0];
        const body = parseJsonBody<UpdateExchangeInput>(event.body);
        const result = await service.updateExchange(user, exchangeId, body);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'POST' && path === '/wishlist') {
        const body = parseJsonBody<UpsertWishlistInput>(event.body);
        const result = await service.upsertWishlist(user, body);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'GET' && path === '/wishlist') {
        const exchangeId = event.queryStringParameters?.exchangeId ?? '';
        const result = await service.getMyWishlist(user, exchangeId);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'POST' && path === '/restrictions') {
        const body = parseJsonBody<AddRestrictionInput>(event.body);
        const result = await service.addRestriction(user, body);
        return jsonResponse(result.alreadyExists ? 200 : 201, result, requestOrigin);
      }

      if (
        method === 'DELETE' &&
        (path === '/restrictions/{restrictionId}' || /^\/restrictions\/[^/]+$/.test(path))
      ) {
        const restrictionId =
          event.pathParameters?.restrictionId ?? path.replace(/^\/restrictions\//, '').split('/')[0];
        const exchangeId = event.queryStringParameters?.exchangeId;
        const result = await service.deleteRestriction(user, restrictionId, exchangeId);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'POST' && path === '/draw') {
        const body = parseJsonBody<DrawExchangeInput>(event.body);
        const result = await service.drawExchange(user, body);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'GET' && path === '/my-assignment') {
        const exchangeId = event.queryStringParameters?.exchangeId ?? '';
        const result = await service.getMyAssignment(user, exchangeId);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'POST' && path === '/dropout') {
        const body = parseJsonBody<DropoutInput>(event.body);
        const result = await service.handleDropout(user, body);
        return jsonResponse(200, result, requestOrigin);
      }

      if (method === 'GET' && path === '/notifications') {
        const exchangeId = event.queryStringParameters?.exchangeId;
        const result = await service.listNotifications(user, exchangeId);
        return jsonResponse(200, result, requestOrigin);
      }

      if (
        method === 'POST' &&
        (path === '/notifications/{notificationId}/read' ||
          /^\/notifications\/[^/]+\/read$/.test(path))
      ) {
        const notificationId =
          event.pathParameters?.notificationId ??
          path.replace(/^\/notifications\//, '').replace(/\/read$/, '');
        const result = await service.markNotificationRead(user, notificationId);
        return jsonResponse(200, result, requestOrigin);
      }

      throw new HttpError(404, 'ROUTE_NOT_FOUND', `Unsupported route: ${method} ${path}`);
    } catch (error) {
      return errorResponse(error, requestOrigin);
    }
  };
}

export const handler = createApiHandler();
