"use client";

import { useCallContext } from "@/contexts/call-context";
import { useCallback, useEffect } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
export const useCallDevices = () => {
  const { state, dispatch, webrtc } = useCallContext();

  const enumerate = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      dispatch({
        type: "SET_VIDEO_DEVICES",
        payload: devices.filter((d) => d.kind === "videoinput"),
      });
      dispatch({
        type: "SET_AUDIO_DEVICES",
        payload: devices.filter((d) => d.kind === "audioinput"),
      });
    } catch (error) {
      console.error("[Call] Failed to enumerate devices", error);
    }
  }, [dispatch]);

  useEffect(() => {
    navigator.mediaDevices.enumerateDevices().then((devices) => {
      dispatch({
        type: "SET_VIDEO_DEVICES",
        payload: devices.filter((d) => d.kind === "videoinput"),
      });
      dispatch({
        type: "SET_AUDIO_DEVICES",
        payload: devices.filter((d) => d.kind === "audioinput"),
      });
    });
  }, [dispatch]);

  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.addEventListener) {
      return;
    }
    const onDeviceChange = () => {
      enumerate();
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        onDeviceChange
      );
    };
  }, [enumerate]);

  const handleDeviceChange = useCallback(
    async (type: "video" | "audio", deviceId: string) => {
      // Pre-join: just set the selected device; preview effect will refresh
      if (!state.joined) {
        if (type === "video") {
          dispatch({ type: "SET_SELECTED_VIDEO", payload: deviceId });
        } else {
          dispatch({ type: "SET_SELECTED_AUDIO", payload: deviceId });
        }
        return;
      }

      try {
        console.log(`[Call] Switching ${type} device to:`, deviceId);

        if (type === "video") {
          // Use the new WebRTC client function that handles simulcast
          await webrtc.switchVideoDevice(deviceId);
          dispatch({ type: "SET_SELECTED_VIDEO", payload: deviceId });
        } else if (type === "audio") {
          // Use the new WebRTC client function
          await webrtc.switchAudioDevice(deviceId);
          dispatch({ type: "SET_SELECTED_AUDIO", payload: deviceId });
        }

        enumerate();
      } catch (error) {
        console.error(`[Call] Error switching ${type} device:`, error);
        alertToast.error(`Failed to switch ${type} device. Please try again.`);
      }
    },
    [
      state.joined,
      webrtc,
      dispatch,
      enumerate,
    ]
  );

  return {
    videoDevices: state.videoDevices,
    audioDevices: state.audioDevices,
    selectedVideo: state.selectedVideo,
    selectedAudio: state.selectedAudio,
    handleDeviceChange,
  };
};
