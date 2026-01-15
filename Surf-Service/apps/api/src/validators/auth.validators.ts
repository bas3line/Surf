/**
 * Auth Validators
 * Validation schemas for authentication endpoints
 */

import { z } from "zod";
import {
  emailSchema,
  passwordSchema,
  nameSchema,
} from "./common.validators";

// ============ Login ============

/**
 * Login request schema
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional().default(false),
});

// ============ Register ============

/**
 * Register request schema
 */
export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: nameSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the terms of service" }),
  }),
});

// ============ Forgot Password ============

/**
 * Forgot password request schema
 */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

// ============ Reset Password ============

/**
 * Reset password request schema
 */
export const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  password: passwordSchema,
  confirmPassword: z.string().min(1, "Confirm password is required"),
}).refine(
  (data) => data.password === data.confirmPassword,
  {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  }
);

// ============ Change Password ============

/**
 * Change password request schema
 */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordSchema,
  confirmPassword: z.string().min(1, "Confirm password is required"),
}).refine(
  (data) => data.newPassword === data.confirmPassword,
  {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  }
).refine(
  (data) => data.currentPassword !== data.newPassword,
  {
    message: "New password must be different from current password",
    path: ["newPassword"],
  }
);

// ============ Verify Email ============

/**
 * Verify email request schema
 */
export const verifyEmailSchema = z.object({
  token: z.string().min(1, "Verification token is required"),
});

/**
 * Resend verification request schema
 */
export const resendVerificationSchema = z.object({
  email: emailSchema,
});

// ============ OAuth ============

/**
 * OAuth callback query schema
 */
export const oauthCallbackSchema = z.object({
  code: z.string().min(1, "Authorization code is required"),
  state: z.string().optional(),
});

/**
 * OAuth provider param schema
 */
export const oauthProviderSchema = z.object({
  provider: z.enum(["google", "github", "apple"]),
});

// ============ Session ============

/**
 * Refresh token schema
 */
export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

/**
 * Revoke session params schema
 */
export const revokeSessionParamsSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
});

// ============ Two-Factor Authentication ============

/**
 * Enable 2FA schema
 */
export const enable2FASchema = z.object({
  password: z.string().min(1, "Password is required for verification"),
});

/**
 * Verify 2FA schema
 */
export const verify2FASchema = z.object({
  code: z
    .string()
    .length(6, "Code must be 6 digits")
    .regex(/^\d{6}$/, "Code must contain only digits"),
});

/**
 * Disable 2FA schema
 */
export const disable2FASchema = z.object({
  password: z.string().min(1, "Password is required for verification"),
  code: z
    .string()
    .length(6, "Code must be 6 digits")
    .regex(/^\d{6}$/, "Code must contain only digits"),
});

// ============ API Key ============

/**
 * Create API key schema
 */
export const createApiKeySchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  expiresIn: z.enum(["30d", "90d", "180d", "365d", "never"]).optional(),
  scopes: z.array(z.string()).optional(),
});

/**
 * Revoke API key params schema
 */
export const revokeApiKeyParamsSchema = z.object({
  keyId: z.string().min(1, "Key ID is required"),
});

// ============ Export Types ============

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type OAuthCallbackQuery = z.infer<typeof oauthCallbackSchema>;
export type OAuthProviderParams = z.infer<typeof oauthProviderSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type RevokeSessionParams = z.infer<typeof revokeSessionParamsSchema>;
export type Enable2FAInput = z.infer<typeof enable2FASchema>;
export type Verify2FAInput = z.infer<typeof verify2FASchema>;
export type Disable2FAInput = z.infer<typeof disable2FASchema>;
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
export type RevokeApiKeyParams = z.infer<typeof revokeApiKeyParamsSchema>;
