import { defineFunction } from '@aws-amplify/backend';

export const apiFunction = defineFunction({
  name: 'secret-santa-api',
  entry: './handler.ts',
  timeoutSeconds: 30,
  // Colocate with the `data` stack to avoid a circular dependency between
  // `allow.resource(apiFunction)` (data -> function) and DynamoDB table env/IAM grants (function -> data).
  resourceGroupName: 'data',
});
