import { defineBackend } from '@aws-amplify/backend';
import { Stack } from 'aws-cdk-lib';
import {
  AuthorizationType,
  CognitoUserPoolsAuthorizer,
  Cors,
  LambdaIntegration,
  RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import { auth } from './auth/resource.ts';
import { data } from './data/resource.ts';
import { apiFunction } from './functions/api/resource.ts';
import { matcherFunction } from './functions/matcher-placeholder/resource.ts';

export const backend = defineBackend({
  auth,
  data,
  apiFunction,
  matcherFunction,
});

// 1. Grant API Lambda read/write access to Amplify-provisioned DynamoDB tables
const tables = backend.data.resources.tables;
const exchangeTable = tables.Exchange;
const participantTable = tables.Participant;
const wishlistTable = tables.Wishlist;
const restrictionTable = tables.Restriction;
const assignmentTable = tables.Assignment;

const apiLambda = backend.apiFunction.resources.lambda;
exchangeTable.grantReadWriteData(apiLambda);
participantTable.grantReadWriteData(apiLambda);
wishlistTable.grantReadWriteData(apiLambda);
restrictionTable.grantReadWriteData(apiLambda);
assignmentTable.grantReadWriteData(apiLambda);

backend.apiFunction.addEnvironment('EXCHANGE_TABLE_NAME', exchangeTable.tableName);
backend.apiFunction.addEnvironment('PARTICIPANT_TABLE_NAME', participantTable.tableName);
backend.apiFunction.addEnvironment('WISHLIST_TABLE_NAME', wishlistTable.tableName);
backend.apiFunction.addEnvironment('RESTRICTION_TABLE_NAME', restrictionTable.tableName);
backend.apiFunction.addEnvironment('ASSIGNMENT_TABLE_NAME', assignmentTable.tableName);

// 2. Grant API Lambda permission to invoke Member 3's matching Lambda
const matcherLambda = backend.matcherFunction.resources.lambda;
matcherLambda.grantInvoke(apiLambda);
backend.apiFunction.addEnvironment('MATCHER_FUNCTION_NAME', matcherLambda.functionName);

// 3. Provision Amazon API Gateway REST API protected by Cognito User Pool Authorizer
const apiStack = backend.createStack('SecretSantaApiStack');

const restApi = new RestApi(apiStack, 'SecretSantaRestApi', {
  restApiName: 'SecretSantaApi',
  deployOptions: {
    stageName: 'prod',
  },
  defaultCorsPreflightOptions: {
    allowOrigins: Cors.ALL_ORIGINS,
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Amz-Date',
      'X-Api-Key',
      'X-Amz-Security-Token',
    ],
  },
});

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

// /exchanges/{exchangeId} (GET)
const exchangeDetailResource = exchangesResource.addResource('{exchangeId}');
exchangeDetailResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);

// /wishlist (POST)
const wishlistResource = restApi.root.addResource('wishlist');
wishlistResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /restrictions (POST)
const restrictionsResource = restApi.root.addResource('restrictions');
restrictionsResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /draw (POST)
const drawResource = restApi.root.addResource('draw');
drawResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// /my-assignment (GET)
const myAssignmentResource = restApi.root.addResource('my-assignment');
myAssignmentResource.addMethod('GET', lambdaIntegration, protectedMethodOptions);

// /dropout (POST)
const dropoutResource = restApi.root.addResource('dropout');
dropoutResource.addMethod('POST', lambdaIntegration, protectedMethodOptions);

// 4. Export API endpoint into amplify_outputs.json under `custom.API`
backend.addOutput({
  custom: {
    API: {
      [restApi.restApiName]: {
        endpoint: restApi.url,
        region: Stack.of(restApi).region,
        apiName: restApi.restApiName,
      },
    },
  },
});
