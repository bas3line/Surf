/**
 * Call Validators
 * Validation schemas for call-related endpoints
 */

import { z } from "zod";
import {
  callIdSchema,
  emailArraySchema,
  nameSchema,
  isoDateSchema,
  paginationSchema,
} from "./common.validators";

// ============ Create Call ============

/**
 * Create call request schema
 */
export const createCallSchema = z.object({
  name: nameSchema.optional(),
  members: emailArraySchema.optional(),
  accessType: z.enum(["open", "request"]).default("open"),
  scheduled: z
    .object({
      startTime: isoDateSchema,
      endTime: isoDateSchema.optional(),
    })
    .optional(),
});

// ============ Join Call ============

/**
 * Join call params schema
 */
export const joinCallParamsSchema = z.object({
  id: callIdSchema,
});

/**
 * Join call body schema
 */
export const joinCallBodySchema = z.object({
  displayName: nameSchema.optional(),
});

// ============ Update Call ============

/**
 * Update call params schema
 */
export const updateCallParamsSchema = z.object({
  id: callIdSchema,
});

/**
 * Update call body schema
 */
export const updateCallBodySchema = z.object({
  name: nameSchema.optional(),
  accessType: z.enum(["open", "request"]).optional(),
  isLocked: z.boolean().optional(),
});

// ============ End Call ============

/**
 * End call params schema
 */
export const endCallParamsSchema = z.object({
  id: callIdSchema,
});

// ============ Get Call ============

/**
 * Get call params schema
 */
export const getCallParamsSchema = z.object({
  id: callIdSchema,
});

// ============ List Calls ============

/**
 * List calls query schema
 */
export const listCallsQuerySchema = paginationSchema.extend({
  status: z.enum(["active", "ended", "scheduled"]).optional(),
  role: z.enum(["creator", "participant"]).optional(),
});

// ============ Call Participants ============

/**
 * Add participant schema
 */
export const addParticipantSchema = z.object({
  userId: z.string().optional(),
  email: z.string().email().optional(),
}).refine(
  (data) => data.userId || data.email,
  "Either userId or email is required"
);

/**
 * Remove participant params schema
 */
export const removeParticipantParamsSchema = z.object({
  callId: callIdSchema,
  participantId: z.string(),
});

// ============ Call Lock ============

/**
 * Lock/unlock call params schema
 */
export const toggleLockParamsSchema = z.object({
  id: callIdSchema,
});

// ============ Call Recording ============

/**
 * Start recording schema
 */
export const startRecordingSchema = z.object({
  callId: callIdSchema,
  format: z.enum(["mp4", "webm", "mp3"]).default("mp4"),
});

/**
 * Stop recording params schema
 */
export const stopRecordingParamsSchema = z.object({
  callId: callIdSchema,
});

// ============ Call History ============

/**
 * Call history query schema
 */
export const callHistoryQuerySchema = paginationSchema.extend({
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  hasRecording: z
    .string()
    .transform((val) => val === "true")
    .optional(),
});

// ============ Call Access Request ============

/**
 * Request call access schema
 */
export const requestAccessSchema = z.object({
  callId: callIdSchema,
  message: z.string().max(500).optional(),
});

/**
 * Respond to access request schema
 */
export const respondAccessRequestSchema = z.object({
  requestId: z.string(),
  action: z.enum(["approve", "deny"]),
});

// ============ Export Types ============

export type CreateCallInput = z.infer<typeof createCallSchema>;
export type JoinCallParams = z.infer<typeof joinCallParamsSchema>;
export type JoinCallBody = z.infer<typeof joinCallBodySchema>;
export type UpdateCallParams = z.infer<typeof updateCallParamsSchema>;
export type UpdateCallBody = z.infer<typeof updateCallBodySchema>;
export type EndCallParams = z.infer<typeof endCallParamsSchema>;
export type GetCallParams = z.infer<typeof getCallParamsSchema>;
export type ListCallsQuery = z.infer<typeof listCallsQuerySchema>;
export type AddParticipantInput = z.infer<typeof addParticipantSchema>;
export type RemoveParticipantParams = z.infer<typeof removeParticipantParamsSchema>;
export type ToggleLockParams = z.infer<typeof toggleLockParamsSchema>;
export type StartRecordingInput = z.infer<typeof startRecordingSchema>;
export type StopRecordingParams = z.infer<typeof stopRecordingParamsSchema>;
export type CallHistoryQuery = z.infer<typeof callHistoryQuerySchema>;
export type RequestAccessInput = z.infer<typeof requestAccessSchema>;
export type RespondAccessRequestInput = z.infer<typeof respondAccessRequestSchema>;
