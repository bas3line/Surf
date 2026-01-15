/**
 * WebSocket Package
 * Real-time communication support
 */

export * from "./types.js";
export { WSServer } from "./server.js";
export { WSClient, type WSClientConfig, type MessageCallback, type ErrorCallback, type StatusCallback } from "./client.js";
export { Room, RoomManager, type RoomState, type RoomParticipant, type RoomEvents } from "./rooms.js";

// Signaling client for Shonen-Media compatibility
export {
  SignalingClient,
  createSignalingClient,
  type SignalingClientConfig,
  type SignalingEventHandlers,
  type SignalingMessage,
  type SignalingMessageType,
  type ParticipantInfo,
  // Message types
  type OfferMessage,
  type IceCandidateMessage,
  type LeaveMessage,
  type MuteMessage,
  type StartRecordingMessage,
  type StopRecordingMessage,
  type AnswerMessage,
  type ServerIceCandidateMessage,
  type ParticipantJoinedMessage,
  type ParticipantLeftMessage,
  type TrackAddedMessage,
  type TrackRemovedMessage,
  type ParticipantMutedMessage,
  type TranscriptionMessage,
  type RoomInfoMessage,
  type RecordingStartedMessage,
  type RecordingStoppedMessage,
  type SignalingErrorMessage,
} from "./signaling.js";
