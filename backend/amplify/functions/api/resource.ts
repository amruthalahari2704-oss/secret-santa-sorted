import { defineFunction } from '@aws-amplify/backend';

export const apiFunction = defineFunction({
  name: 'secret-santa-api',
  entry: './handler.ts',
  timeoutSeconds: 30,
});
