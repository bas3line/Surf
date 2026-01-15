"use client";

import { useCallback, useEffect, useRef } from "react";
import { useCallContext } from "@/contexts/call-context";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { showDismissibleToast } from "@/components/toasts/dismissible-toast";
import { apiClient } from "@/lib/api-client";

export const useCallMediaControls = () => {
  const { state, dispatch, webrtc } = useCallContext();
  // Track recording ID for reference
  const recordingIdRef = useRef<string | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recordingIdRef.current = null;
    };
  }, []);

  const toggleCamera = useCallback(() => {
    webrtc.toggleVideo();
    dispatch({ type: "SET_LOCAL_CAMERA_ON", payload: !webrtc.isVideoEnabled });
  }, [webrtc, dispatch]);

  const toggleMic = useCallback(() => {
    webrtc.toggleAudio();
    dispatch({ type: "SET_LOCAL_MIC_ON", payload: !webrtc.isAudioEnabled });
  }, [webrtc, dispatch]);

  /**
   * Toggle recording - uses server-side recording via Rust media engine
   * Recording is captured on the server, uploaded to R2, and available via presigned URLs
   */
  const toggleRecording = useCallback(async () => {
    if (!state.callId) {
      alertToast.error("No active call to record");
      return;
    }

    try {
      if (state.isRecording) {
        // Stop server-side recording
        alertToast.info("Stopping recording...");

        const response = await apiClient.post(`/recording/stop/${state.callId}`);
        const result = response.data;

        dispatch({ type: "SET_RECORDING", payload: false });
        dispatch({ type: "SET_RECORDING_STARTED_AT", payload: null });

        // Check if recording was successfully uploaded to R2
        if (result.recording?.status === "completed") {
          showDismissibleToast("Recording saved! It will be available for 7 days.");
        } else {
          alertToast.error("Recording may not have saved correctly. Check your recordings page.");
        }

        // Cleanup
        recordingIdRef.current = null;
      } else {
        // Start server-side recording
        const response = await apiClient.post(`/recording/start/${state.callId}`);
        const data = response.data;
        recordingIdRef.current = data.recording?.id || null;

        dispatch({ type: "SET_RECORDING", payload: true });
        dispatch({ type: "SET_RECORDING_STARTED_AT", payload: new Date() });
        showDismissibleToast("Recording started - all participants are being recorded server-side");
      }
    } catch (error) {
      console.error("Error toggling recording:", error);
      // Extract error message from axios error
      let errorMessage = "Failed to toggle recording";
      if (error && typeof error === "object" && "response" in error) {
        const axiosError = error as { response?: { data?: { error?: string | { message?: string }; message?: string } } };
        const data = axiosError.response?.data;
        if (typeof data?.error === "string") {
          errorMessage = data.error;
        } else if (data?.error?.message) {
          errorMessage = data.error.message;
        } else if (data?.message) {
          errorMessage = data.message;
        }
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }
      alertToast.error(errorMessage);
      dispatch({ type: "SET_RECORDING", payload: false });
    }
  }, [state.callId, state.isRecording, dispatch]);

  const resolutionMap: Record<string, { width: number; height: number }> = {
    "720p": { width: 1280, height: 720 },
    "1080p": { width: 1920, height: 1080 },
    "1440p": { width: 2560, height: 1440 },
    "4k": { width: 3840, height: 2160 },
  };

  const handleToggleScreenShare = useCallback(async (options?: { resolution?: string; frameRate?: number }) => {
    try {
      if (webrtc.isScreenSharing) {
        await webrtc.stopScreenShare();
        dispatch({ type: "SET_SCREEN_SHARING", payload: false });
        dispatch({ type: "SET_SCREEN_STREAM", payload: null });
      } else {
        const defaultResolution = { width: 1920, height: 1080 };
        const resolution = (options?.resolution && resolutionMap[options.resolution]) || defaultResolution;
        const frameRate = options?.frameRate || 30;

        // Get display media with options
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: resolution.width, max: resolution.width },
            height: { ideal: resolution.height, max: resolution.height },
            frameRate: { ideal: frameRate, max: frameRate },
          },
          audio: false,
        });

        // Store the screen stream in state so we can show it in the video grid
        dispatch({ type: "SET_SCREEN_STREAM", payload: stream });
        dispatch({ type: "SET_SCREEN_SHARING", payload: true });

        // Handle when user stops sharing via browser UI
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            dispatch({ type: "SET_SCREEN_SHARING", payload: false });
            dispatch({ type: "SET_SCREEN_STREAM", payload: null });
          };
        }

        // Start sharing via WebRTC
        await webrtc.startScreenShare();
      }
    } catch (err) {
      console.error("Error toggling screen share:", err);
      dispatch({ type: "SET_SCREEN_SHARING", payload: false });
      dispatch({ type: "SET_SCREEN_STREAM", payload: null });
      if ((err as Error).name !== "NotAllowedError") {
        alertToast.error("Failed to start screen share");
      }
    }
  }, [webrtc, dispatch]);

  // Update screen share quality mid-stream
  const updateScreenShareQuality = useCallback(async (options: { resolution?: string; frameRate?: number }) => {
    if (!state.screenStream || !state.isScreenSharing) return;

    try {
      const videoTrack = state.screenStream.getVideoTracks()[0];
      if (!videoTrack) return;

      const resolution = options.resolution ? resolutionMap[options.resolution] : null;
      const constraints: MediaTrackConstraints = {};

      if (resolution) {
        constraints.width = { ideal: resolution.width, max: resolution.width };
        constraints.height = { ideal: resolution.height, max: resolution.height };
      }
      if (options.frameRate) {
        constraints.frameRate = { ideal: options.frameRate, max: options.frameRate };
      }

      await videoTrack.applyConstraints(constraints);
      alertToast.success("Screen share quality updated");
    } catch (err) {
      console.error("Error updating screen share quality:", err);
      alertToast.error("Failed to update screen share quality");
    }
  }, [state.screenStream, state.isScreenSharing]);

  const handleHangup = useCallback(async () => {
    try {
      if (state.callId) {
        await apiClient.post("/calls/record-leave", { callId: state.callId });
      }
    } catch (error) {
      console.error("Failed to record call leave:", error);
    }

    // Cleanup
    webrtc.disconnect();

    dispatch({ type: "SET_REMOTE_AUDIOS", payload: [] });
    dispatch({ type: "SET_MY_PRODUCER_IDS", payload: [] });
    dispatch({ type: "SET_JOINED", payload: false });
    dispatch({ type: "SET_SCREEN_SHARING", payload: false });

    // Navigate to feedback page instead of calls list
    if (state.callId) {
      window.location.href = `/app/call/${state.callId}/feedback`;
    } else {
      window.location.href = "/app/call";
    }
  }, [state.callId, webrtc, dispatch]);

  const handleEndCall = useCallback(async () => {
    if (!state.callId) return;

    try {
      await apiClient.post(`/calls/${state.callId}/end`);

      // Cleanup local state
      webrtc.disconnect();
      dispatch({ type: "SET_REMOTE_AUDIOS", payload: [] });
      dispatch({ type: "SET_MY_PRODUCER_IDS", payload: [] });
      dispatch({ type: "SET_JOINED", payload: false });
      dispatch({ type: "SET_SCREEN_SHARING", payload: false });

      // Reload the page to show the call summary
      window.location.reload();
    } catch (error) {
      console.error("Failed to end call:", error);
      alertToast.error("Failed to end call");
    }
  }, [state.callId, webrtc, dispatch]);

  const toggleLock = useCallback(async () => {
    if (!state.callId) return;

    try {
      const endpoint = state.isLocked ? "unlock" : "lock";
      const response = await apiClient.post(`/calls/${state.callId}/${endpoint}`);
      const data = response.data;
      dispatch({ type: "SET_LOCKED", payload: data.isLocked });
      showDismissibleToast(data.isLocked ? "Meeting locked" : "Meeting unlocked");
    } catch (error) {
      console.error("Failed to toggle meeting lock:", error);
      alertToast.error(error instanceof Error ? error.message : "Failed to toggle meeting lock");
    }
  }, [state.callId, state.isLocked, dispatch]);

  const toggleAccessType = useCallback(async () => {
    if (!state.callId) return;

    try {
      const newAccessType = state.accessType === "open" ? "request" : "open";
      const response = await apiClient.patch(`/calls/${state.callId}/access-type`, { accessType: newAccessType });
      const data = response.data;
      dispatch({ type: "SET_ACCESS_TYPE", payload: data.accessType });
      showDismissibleToast(
        data.accessType === "open"
          ? "Meeting is now open to anyone"
          : "Meeting now requires approval to join"
      );
    } catch (error) {
      console.error("Failed to toggle access type:", error);
      alertToast.error(error instanceof Error ? error.message : "Failed to toggle access type");
    }
  }, [state.callId, state.accessType, dispatch]);

  return {
    toggleCamera,
    toggleMic,
    toggleRecording,
    handleToggleScreenShare,
    updateScreenShareQuality,
    handleHangup,
    handleEndCall,
    toggleLock,
    toggleAccessType,
    isScreenSharing: state.isScreenSharing,
    isMicOn: state.isLocalMicOn,
    isRecording: state.isRecording,
    isLocked: state.isLocked,
    accessType: state.accessType,
  };
};
