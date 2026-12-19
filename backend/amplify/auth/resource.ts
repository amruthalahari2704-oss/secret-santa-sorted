import { defineAuth } from '@aws-amplify/backend';

/**
 * Amazon Cognito authentication configuration for Secret Santa, Sorted.
 * - Enables email-based sign-up, verification, sign-in, and sign-out.
 * - Stores optional display name (`fullname`) for participant profiles.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    fullname: {
      mutable: true,
      required: false,
    },
  },
});
