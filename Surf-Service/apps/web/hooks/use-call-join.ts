"use client";

import { useCallContext } from "@/contexts/call-context";
import { useCallback } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { useSidebar } from "@surf/ui/components/sidebar";
import { apiClient } from "@/lib/api-client";

export const useCallJoin = () => {
  const { state, dispatch, webrtc, session } = useCallContext();
  const { open, setOpen } = useSidebar();

  const recordCallParticipation = useCallback(async (callId: string) => {
    try {
      await apiClient.post("/calls/record-participation", { callId });
    } catch (error) {
      console.error("Error recording call participation:", error);
    }
  }, []);

  const handleJoin = useCallback(async () => {
    console.log("[Call] handleJoin called, callId:", state.callId, "userId:", session?.user?.id);

    if (!state.callId) {
      console.warn("[Call] No callId, aborting join");
      return;
    }

    try {
      console.log("[Call] Starting join process with callId:", state.callId);

      // Stop preview stream
      if (state.previewStream) {
        state.previewStream.getTracks().forEach((track) => track.stop());
        dispatch({ type: "SET_PREVIEW_STREAM", payload: null });
      }

      // Connect to WebRTC
      webrtc.connect();

      // Initialize media with selected devices
      const hasVideo = !!state.selectedVideo || state.isLocalCameraOn;
      const hasAudio = !!state.selectedAudio || state.isLocalMicOn;

      try {
        const stream = await webrtc.initializeMedia(
          hasAudio,
          hasVideo,
          state.selectedAudio || undefined,
          state.selectedVideo || undefined
        );

        // Allow joining even without media devices (can add them later)
        if (!stream && !webrtc.localStream) {
          alertToast.info("Joined without camera/microphone - you can enable them later");
        }

        // Apply user preferences if we have tracks
        if (webrtc.localStream) {
          const audioTrack = webrtc.localStream.getAudioTracks()[0];
          if (audioTrack) {
            audioTrack.enabled = state.isLocalMicOn;
          }

          const videoTrack = webrtc.localStream.getVideoTracks()[0];
          if (videoTrack) {
            videoTrack.enabled = state.isLocalCameraOn;
          }
        }

        dispatch({ type: "SET_JOINED", payload: true });
        console.log("[Call] Successfully joined");

        if (session?.user?.id) {
          await recordCallParticipation(state.callId);
        }
      } catch (err) {
        console.error("Error getting user media:", err);
        // Still allow joining without devices
        dispatch({ type: "SET_JOINED", payload: true });
        alertToast.info("Joined without camera/microphone");
      }
    } catch (error) {
      console.error("Error joining call:", error);
      alertToast.error("Failed to join call");
    }

    if (open) {
      setOpen(false);
    }
  }, [state, webrtc, dispatch, session, open, setOpen, recordCallParticipation]);

  return { handleJoin };
};
