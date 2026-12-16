import { createAuthClient } from 'better-auth/react';
import { emailOTPClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({ plugins: [emailOTPClient()] });

export const WRONG_CODE_MESSAGE =
  'That code is wrong or expired. Check the latest email or send a new code.';
export const TOO_MANY_TRIES_MESSAGE = 'Too many tries. Send a new code.';

export function otpErrorMessage(error: { code?: string } | null | undefined): string {
  return error?.code === 'TOO_MANY_ATTEMPTS' ? TOO_MANY_TRIES_MESSAGE : WRONG_CODE_MESSAGE;
}

export const NEXT_STORAGE_KEY = 'mua:next';
