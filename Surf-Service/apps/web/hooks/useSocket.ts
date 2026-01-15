"use client";

/**
 * Global socket hook for app-level real-time features (notifications, presence, etc.)
 *
 * NOTE: This is NOT for WebRTC calls. Calls use useWebRTCClient through CallProvider,
 * which properly connects to the media server with userId/roomId params.
 *
 * This hook connects to the main backend's WebSocket endpoint for:
 * - Real-time notifications
 * - User presence/online status
 * - Contact request updates
 *
 * TODO: Implement when backend has a notifications WebSocket endpoint
 */
export function useSocket() {
  // Not yet implemented - backend needs a /ws/notifications endpoint
  // that doesn't require roomId (unlike the media server's /signaling endpoint)
  return { socket: null, connected: false };
}
