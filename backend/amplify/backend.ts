import { defineBackend } from '@aws-amplify/backend';
import { Duration, Stack } from 'aws-cdk-lib';
import {
  AuthorizationType,
  CognitoUserPoolsAuthorizer,
  LambdaIntegration,
  ResponseType,
  RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import type { ITable } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Code, Function as LambdaFunction, Runtime } from 'aws-cdk-lib/aws-lambda';
import { fileURLToPath } from 'node:url';
import { auth } from './auth/resource.ts';
import { data } from './data/resource.ts';
import { apiFunction } from './functions/api/resource.ts';

function resolveAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGIN ?? '';
  const configured = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0 && origin !== '*');

  if (configured.length > 0) {
    return configured;
  }

  // Never allow wildcard `*` origins. Supply ALLOWED_ORIGINS with your Amplify URL in production.
  return ['http://localhost:5173', 'http://127.0.0.1:5173'];
}

function resolveExternalMatcherConfig(): { functionName: string; functionArn: string } | null {
  const functionArn = process.env.MATCHER_FUNCTION_ARN?.trim() ?? '';
  const explicitName = process.env.MATCHER_FUNCTION_NAME?.trim() ?? '';

  if (!functionArn) {
    return null;
  }

  if (!/^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[a-zA-Z0-9-_]+/.test(functionArn)) {
    throw new Error(
      'Invalid MATCHER_FUNCTION_ARN format. Expected arn:aws:lambda:<region>:<account-id>:function:<name>.'
    );
  }

  const arnParts = functionArn.split(':');
  const inferredName = arnParts[6] ?? '';
  const functionName = explicitName || inferredName;

  if (!functionName) {
    throw new Error('Could not resolve MATCHER_FUNCTION_NAME from MATCHER_FUNCTION_ARN.');
  }

  return { functionName, functionArn };
}

function grantTableActions(
  grantee: LambdaFunction,
  table: ITable,
  actions: string[],
  indexNames: string[] = []
): void {
  const resources = [
    table.tableArn,
    ...indexNames.map((indexName) => `${table.tableArn}/index/${indexName}`),
  ];

  grantee.addToRolePolicy(
    new PolicyStatement({
      actions,
      resources,
    })
  );
}

export const backend = defineBackend({
  auth,
  data,
  apiFunction,
});

// 1. Grant API Lambda least-privilege access to all 6 Amplify-provisioned DynamoDB tables.
//    No wildcard actions and no `dynamodb:Scan` are granted anywhere.
const tables = backend.data.resources.tables;
const exchangeTable = tables.Exchange;
const participantTable = tables.Participant;
const wishlistTable = tables.Wishlist;
const restrictionTable = tables.Restriction;
const assignmentTable = tables.Assignment;
const notificationTable = tables.Notification;

const apiLambda = backend.apiFunction.resources.lambda as LambdaFunction;

grantTableActions(
  apiLambda,
  exchangeTable,
  ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:Query'],
  ['exchangesByJoinCode']
);
grantTableActions(
  apiLambda,
  participantTable,
  ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:Query'],
  ['participantsByExchangeId', 'participantsByUserId']
);
grantTableActions(
  apiLambda,
  wishlistTable,
  ['dynamodb:PutItem', 'dynamodb:Query'],
  ['wishlistsByParticipantId']
);
grantTableActions(
  apiLambda,
  restrictionTable,
  ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:DeleteItem', 'dynamodb:Query'],
  ['restrictionsByExchangeId', 'restrictionsByGiverId']
);
grantTableActions(
  apiLambda,
  assignmentTable,
  ['dynamodb:PutItem', 'dynamodb:DeleteItem', 'dynamodb:BatchWriteItem', 'dynamodb:Query'],
  ['assignmentsByExchangeId', 'assignmentsByGiverId']
);
grantTableActions(
  apiLambda,
  notificationTable,
  ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:Query'],
  ['notificationsByUserId']
);

const allowedOrigins = resolveAllowedOrigins();

backend.apiFunction.addEnvironment('EXCHANGE_TABLE_NAME', exchangeTable.tableName);
backend.apiFunction.addEnvironment('PARTICIPANT_TABLE_NAME', participantTable.tableName);
backend.apiFunction.addEnvironment('WISHLIST_TABLE_NAME', wishlistTable.tableName);
backend.apiFunction.addEnvironment('RESTRICTION_TABLE_NAME', restrictionTable.tableName);
backend.apiFunction.addEnvironment('ASSIGNMENT_TABLE_NAME', assignmentTable.tableName);
backend.apiFunction.addEnvironment('NOTIFICATION_TABLE_NAME', notificationTable.tableName);
backend.apiFunction.addEnvironment('EXCHANGE_JOIN_CODE_INDEX', 'exchangesByJoinCode');
backend.apiFunction.addEnvironment('PARTICIPANT_EXCHANGE_INDEX', 'participantsByExchangeId');
backend.apiFunction.addEnvironment('PARTICIPANT_USER_INDEX', 'participantsByUserId');
backend.apiFunction.addEnvironment('WISHLIST_PARTICIPANT_INDEX', 'wishlistsByParticipantId');
backend.apiFunction.addEnvironment('RESTRICTION_EXCHANGE_INDEX', 'restrictionsByExchangeId');
backend.apiFunction.addEnvironment('RESTRICTION_GIVER_INDEX', 'restrictionsByGiverId');
backend.apiFunction.addEnvironment('ASSIGNMENT_EXCHANGE_INDEX', 'assignmentsByExchangeId');
backend.apiFunction.addEnvironment('ASSIGNMENT_GIVER_INDEX', 'assignmentsByGiverId');
backend.apiFunction.addEnvironment('NOTIFICATION_USER_INDEX', 'notificationsByUserId');
backend.apiFunction.addEnvironment('ALLOWED_ORIGINS', allowedOrigins.join(','));

// 2. Wire the pure, stateless Python 3.12 GenerateAssignmentsFunction.
//    - If MATCHER_FUNCTION_ARN is supplied (recommended when deployed via SAM template.yaml),
//      bind least-privilege `lambda:InvokeFunction` strictly to that ARN.
//    - Otherwise, deploy the exact same `lambda/matching` Python 3.12 source in an isolated
//      stack with zero DynamoDB permissions, zero DB env vars, and no API Gateway route.
const externalMatcher = resolveExternalMatcherConfig();
let matcherFunctionName: string;
let matcherFunctionArn: string;
let matcherDeploymentMode: 'EXTERNAL_SAM' | 'AMPLIFY_BUNDLED_PYTHON';

if (externalMatcher) {
  matcherFunctionName = externalMatcher.functionName;
  matcherFunctionArn = externalMatcher.functionArn;
  matcherDeploymentMode = 'EXTERNAL_SAM';

  apiLambda.addToRolePolicy(
    new PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [matcherFunctionArn],
    })
  );
} else {
  const matcherStack = backend.createStack('SecretSantaMatcherStack');
  const pythonLambdaCodePath = fileURLToPath(new URL('../../lambda', import.meta.url));

  const generateAssignmentsFn = new LambdaFunction(matcherStack, 'GenerateAssignmentsFunction', {
    runtime: Runtime.PYTHON_3_12,
    handler: 'matching.handler.generateAssignments',
    description:
      'Pure stateless Python 3.12 Secret Santa matcher invoked directly by the API Lambda.',
    code: Code.fromAsset(pythonLambdaCodePath, {
      exclude: ['**/tests/**', '**/__pycache__/**', '**/*.pyc', '**/.pytest_cache/**'],
    }),
    timeout: Duration.seconds(10),
    memorySize: 256,
  });

  generateAssignmentsFn.grantInvoke(apiLambda);
  matcherFunctionName = generateAssignmentsFn.functionName;
  matcherFunctionArn = generateAssignmentsFn.functionArn;
  matcherDeploymentMode = 'AMPLIFY_BUNDLED_PYTHON';
}

backend.apiFunction.addEnvironment('MATCHER_FUNCTION_NAME', matcherFunctionName);

// 3. Provision Amazon API Gateway REST API protected by Cognito User Pool Authorizer
const apiStack = backend.createStack('SecretSantaApiStack');

const restApi = new RestApi(apiStack, 'SecretSantaRestApi', {
  restApiName: 'SecretSantaApi',
  deployOptions: {
    stageName: 'prod',
  },
  defaultCorsPreflightOptions: {
    allowOrigins: allowedOrigins,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Amz-Date',
      'X-Api-Key',
      'X-Amz-Security-Token',
    ],
  },
});

// Ensure browser clients receive CORS headers on API Gateway-generated 4XX/5XX errors
// (such as Cognito authorizer 401/403 rejections) when a single exact origin is configured.
// Never falls back to wildcard `*`.
if (allowedOrigins.length === 1) {
  const exactOriginHeader = `'${allowedOrigins[0]}'`;
  const gatewayCorsHeaders = {
    'Access-Control-Allow-Origin': exactOriginHeader,
    'Access-Control-Allow-Headers': "'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token'",
    'Access-Control-Allow-Methods': "'GET,POST,PATCH,DELETE,OPTIONS'",
  };
  restApi.addGatewayResponse('Default4xxCorsResponse', {
    type: ResponseType.DEFAULT_4XX,
    responseHeaders: gatewayCorsHeaders,
  });
  restApi.addGatewayResponse('Default5xxCorsResponse', {
    type: ResponseType.DEFAULT_5XX,
    responseHeaders: gatewayCorsHeaders,
  });
}

const cognitoAuthorizer = new CognitoUserPoolsAuthorizer(
  apiStack,
  'SecretSantaCognitoAuthorizer',
  {
    cognitoUserPools: [backend.auth.resources.userPool],
  }
);

const lambdaIntegration = new LambdaIntegration(apiLambda, { proxy: true });
const protectedMethodOptions = {
  authorizationType: AuthorizationType.COGNITO,
  authorizer: cognitoAuthorizer,
};

// /exchanges (POST, GET)
const exchangesResource = restApi.root.addResource('exchanges');
exchangesResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);
exchangesResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);

// /exchanges/join (POST)
const joinResource = exchangesResource.addResource('join');
joinResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /exchanges/{exchangeId} (GET, PATCH)
const exchangeDetailResource = exchangesResource.addResource('{exchangeId}');
exchangeDetailResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);
exchangeDetailResource.addMethod('PATCH', lambdaIntegration, protectedMethodOptions);

// /wishlist (POST, GET)
const wishlistResource = restApi.root.addResource('wishlist');
wishlistResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);
wishlistResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);

// /restrictions (POST) & /restrictions/{restrictionId} (DELETE)
const restrictionsResource = restApi.root.addResource('restrictions');
restrictionsResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);
const restrictionDetailResource = restrictionsResource.addResource('{restrictionId}');
restrictionDetailResource.addMethod('DELETE', lambdaIntegration, protectedMethodOptions);

// /draw (POST)
const drawResource = restApi.root.addResource('draw');
drawResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /my-assignment (GET)
const myAssignmentResource = restApi.root.addResource('my-assignment');
myAssignmentResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);

// /dropout (POST)
const dropoutResource = restApi.root.addResource('dropout');
dropoutResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /notifications (GET) & /notifications/{notificationId}/read (POST)
const notificationsResource = restApi.root.addResource('notifications');
notificationsResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);
const notificationDetailResource = notificationsResource.addResource('{notificationId}');
const notificationReadResource = notificationDetailResource.addResource('read');
notificationReadResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// 4. Export API endpoint & matcher reference into amplify_outputs.json under `custom`
backend.addOutput({
  custom: {
    API: {
      [restApi.restApiName]: {
        endpoint: restApi.url,
        region: Stack.of(restApi).region,
        apiName: restApi.restApiName,
      },
    },
    Matcher: {
      functionName: matcherFunctionName,
      functionArn: matcherFunctionArn,
      mode: matcherDeploymentMode,
    },
  },
});
