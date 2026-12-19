import { defineFunction } from '@aws-amplify/backend';

/**
 * Placeholder Lambda function for Member 3's Secret Santa matching algorithm.
 * Replace `./handler.ts` with Member 3's implementation, or point
 * `MATCHER_FUNCTION_NAME` to Member 3's deployed Lambda function.
 */
export const matcherFunction = defineFunction({
  name: 'secret-santa-matcher',
  entry: './handler.ts',
  timeoutSeconds: 30,
});
