/**
 * Validators Index
 * Export all validation schemas
 */

import { z } from "zod";

// ============ Legacy Validators (for backwards compatibility) ============

const ALLOWED_DOMAINS = ["gmail.com", "outlook.com", "yahoo.com", "proton.me"];

const fileIdSchema = z
  .string()
  .min(1, "File ID cannot be empty")
  .max(250, "File ID cannot be longer than 250 characters");

export const createRoomSchema = z.object({
  name: z
    .string()
    .min(1, "Name cannot be empty")
    .max(100, "Name cannot be longer than 100 characters"),
});

export const legacyEmailSchema = z.object({
  email: z
    .string()
    .email("Please enter a valid email address")
    .refine((email) => {
      const [, domain] = email.split("@");
      if (!domain) return false;

      const allowed = ALLOWED_DOMAINS.some(
        (allowed) => domain === allowed || domain.endsWith(`.${allowed}`)
      );
      if (!allowed) return false;

      const labels = domain.split(".");
      if (labels.length < 2 || labels.length > 3) return false;

      const tld = labels.at(-1);
      if (!tld) return false;

      return /^[a-z]{2,63}$/i.test(tld);
    }, "Invalid email, please try again"),
});

export const getFileByIdSchema = z.object({
  id: fileIdSchema,
});

export const deleteFileSchema = z.object({
  id: fileIdSchema,
});

export const updateFileSchema = z.object({
  id: fileIdSchema,
  name: z
    .string()
    .min(1, "Name cannot be empty")
    .max(100, "Name cannot be longer than 100 characters"),
});

export const createFileSchema = z.object({
  name: z
    .string()
    .min(1, "Name cannot be empty")
    .max(100, "Name cannot be longer than 100 characters"),
  mimeType: z
    .string()
    .min(1, "MIME type cannot be empty")
    .max(100, "MIME type cannot be longer than 100 characters"),
  parents: fileIdSchema.optional(),
});

// ============ Common Validators ============

export {
  // ID validators
  uuidSchema,
  callIdSchema,
  idSchema,
  // String validators
  emailSchema,
  passwordSchema,
  nameSchema,
  urlSchema,
  optionalUrlSchema,
  nonEmptyStringSchema,
  optionalStringSchema,
  // Number validators
  positiveIntSchema,
  nonNegativeIntSchema,
  percentageSchema,
  // Date validators
  isoDateSchema,
  futureDateSchema,
  pastDateSchema,
  // Pagination validators
  pageSchema,
  limitSchema,
  sortOrderSchema,
  cursorSchema,
  paginationSchema,
  // Array validators
  emailArraySchema,
  uuidArraySchema,
  stringArraySchema,
  // Object validators
  metadataSchema,
  jsonObjectSchema,
  // File validators
  fileSizeSchema,
  fileTypeSchema,
  // Utility functions
  optional,
  nullable,
  emptyToUndefined,
  // Composite validators
  dateRangeSchema,
  searchQuerySchema,
  // Types
  type PaginationInput,
  type DateRangeInput,
  type SearchQueryInput,
} from "./common.validators";

// ============ Auth Validators ============

export {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  oauthCallbackSchema,
  oauthProviderSchema,
  refreshTokenSchema,
  revokeSessionParamsSchema,
  enable2FASchema,
  verify2FASchema,
  disable2FASchema,
  createApiKeySchema,
  revokeApiKeyParamsSchema,
  // Types
  type LoginInput,
  type RegisterInput,
  type ForgotPasswordInput,
  type ResetPasswordInput,
  type ChangePasswordInput,
  type VerifyEmailInput,
  type ResendVerificationInput,
  type OAuthCallbackQuery,
  type OAuthProviderParams,
  type RefreshTokenInput,
  type RevokeSessionParams,
  type Enable2FAInput,
  type Verify2FAInput,
  type Disable2FAInput,
  type CreateApiKeyInput,
  type RevokeApiKeyParams,
} from "./auth.validators";

// ============ Call Validators ============

export {
  createCallSchema,
  joinCallParamsSchema,
  joinCallBodySchema,
  updateCallParamsSchema,
  updateCallBodySchema,
  endCallParamsSchema,
  getCallParamsSchema,
  listCallsQuerySchema,
  addParticipantSchema,
  removeParticipantParamsSchema,
  toggleLockParamsSchema,
  startRecordingSchema,
  stopRecordingParamsSchema,
  callHistoryQuerySchema,
  requestAccessSchema,
  respondAccessRequestSchema,
  // Types
  type CreateCallInput,
  type JoinCallParams,
  type JoinCallBody,
  type UpdateCallParams,
  type UpdateCallBody,
  type EndCallParams,
  type GetCallParams,
  type ListCallsQuery,
  type AddParticipantInput,
  type RemoveParticipantParams,
  type ToggleLockParams,
  type StartRecordingInput,
  type StopRecordingParams,
  type CallHistoryQuery,
  type RequestAccessInput,
  type RespondAccessRequestInput,
} from "./call.validators";
