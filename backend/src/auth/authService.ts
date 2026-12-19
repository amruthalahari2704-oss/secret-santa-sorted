import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';

export interface SignUpParams {
  email: string;
  password: string;
  fullName?: string;
}

export interface ConfirmSignUpParams {
  email: string;
  confirmationCode: string;
}

export interface SignInParams {
  email: string;
  password: string;
}

export interface ConfirmResetPasswordParams {
  email: string;
  confirmationCode: string;
  newPassword: string;
}

export async function signUpWithEmail({ email, password, fullName }: SignUpParams) {
  const normalizedEmail = email.trim().toLowerCase();
  return signUp({
    username: normalizedEmail,
    password,
    options: {
      userAttributes: {
        email: normalizedEmail,
        ...(fullName?.trim() ? { name: fullName.trim() } : {}),
      },
    },
  });
}

export async function confirmEmailSignUp({ email, confirmationCode }: ConfirmSignUpParams) {
  return confirmSignUp({
    username: email.trim().toLowerCase(),
    confirmationCode: confirmationCode.trim(),
  });
}

export async function resendEmailVerificationCode(email: string) {
  return resendSignUpCode({
    username: email.trim().toLowerCase(),
  });
}

export async function signInWithEmail({ email, password }: SignInParams) {
  return signIn({
    username: email.trim().toLowerCase(),
    password,
  });
}

export async function signOutUser() {
  return signOut();
}

export async function requestPasswordReset(email: string) {
  return resetPassword({
    username: email.trim().toLowerCase(),
  });
}

export async function confirmPasswordReset({
  email,
  confirmationCode,
  newPassword,
}: ConfirmResetPasswordParams) {
  return confirmResetPassword({
    username: email.trim().toLowerCase(),
    confirmationCode: confirmationCode.trim(),
    newPassword,
  });
}

export async function getCurrentAuthenticatedUser() {
  const [user, attributes] = await Promise.all([getCurrentUser(), fetchUserAttributes()]);
  return {
    userId: user.userId,
    username: user.username,
    email: attributes.email,
    fullName: attributes.fullname ?? attributes.name,
  };
}

/**
 * Retrieves the Cognito ID token (JWT) used to authenticate requests
 * against the Cognito-protected API Gateway endpoints.
 */
export async function getCognitoIdToken(): Promise<string> {
  const session = await fetchAuthSession();
  const idToken = session.tokens?.idToken?.toString();
  if (!idToken) {
    throw new Error('No active Cognito session found. Please sign in first.');
  }
  return idToken;
}
