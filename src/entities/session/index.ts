import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email());
const newPassword = z.string().min(8).max(128);
const currentPassword = z.string().min(1).max(128);

export const signUpSchema = z.strictObject({
  name: z.string().trim().min(1).max(128),
  email,
  password: newPassword,
});

export const signInSchema = z.strictObject({
  email,
  password: currentPassword,
});

export const authEmailSchema = z.strictObject({ email });

export const resetPasswordSchema = z.strictObject({
  token: z.string().min(1),
  newPassword,
});

export const changePasswordSchema = z.strictObject({
  currentPassword,
  newPassword,
});

export const sessionIdSchema = z.string().min(1);

export type AuthSuccessDto = { success: true };

export type AuthErrorDto = {
  code:
    | 'VALIDATION_ERROR'
    | 'INVALID_CREDENTIALS'
    | 'EMAIL_NOT_VERIFIED'
    | 'ACCOUNT_FROZEN'
    | 'INVALID_TOKEN'
    | 'UNAUTHENTICATED'
    | 'SESSION_NOT_FRESH'
    | 'FORBIDDEN'
    | 'SESSION_NOT_FOUND'
    | 'RATE_LIMITED'
    | 'INTERNAL_ERROR';
  message: string;
  fieldErrors?: Record<string, string[]>;
};

export type AuthSessionDto = {
  id: string;
  createdAt: string;
  expiresAt: string;
  userAgent: string | null;
  isCurrent: boolean;
};

export type AuthSessionListDto = { sessions: AuthSessionDto[] };
