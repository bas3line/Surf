"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type CameraSettings,
  type ScreenShareSettings,
  type AudioSettings,
  type UserAudioControl,
  type QualityPreset,
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_SCREEN_SHARE_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  QUALITY_PRESETS,
  STORAGE_KEYS,
  saveSettings,
  loadSettings,
  buildVideoConstraints,
  buildAudioConstraints,
  buildScreenShareConstraints,
} from "@/lib/media-settings";

/**
 * Hook for managing media settings with localStorage persistence
 */
export function useMediaSettings() {
  // ============================================================================
  // Camera Settings State
  // ============================================================================
  const [cameraSettings, setCameraSettingsState] = useState<CameraSettings>(DEFAULT_CAMERA_SETTINGS);

  // ============================================================================
  // Audio Settings State
  // ============================================================================
  const [audioSettings, setAudioSettingsState] = useState<AudioSettings>(DEFAULT_AUDIO_SETTINGS);

  // ============================================================================
  // Screen Share Settings State
  // ============================================================================
  const [screenShareSettings, setScreenShareSettingsState] = useState<ScreenShareSettings>(DEFAULT_SCREEN_SHARE_SETTINGS);

  // ============================================================================
  // Quality Preset State
  // ============================================================================
  const [qualityPreset, setQualityPresetState] = useState<QualityPreset>("high");

  // ============================================================================
  // User Audio Controls (mute others)
  // ============================================================================
  const [userAudioControls, setUserAudioControlsState] = useState<Map<string, UserAudioControl>>(new Map());

  // ============================================================================
  // Load settings from localStorage on mount
  // ============================================================================
  useEffect(() => {
    setCameraSettingsState(loadSettings(STORAGE_KEYS.CAMERA_SETTINGS, DEFAULT_CAMERA_SETTINGS));
    setAudioSettingsState(loadSettings(STORAGE_KEYS.AUDIO_SETTINGS, DEFAULT_AUDIO_SETTINGS));
    setScreenShareSettingsState(loadSettings(STORAGE_KEYS.SCREEN_SHARE_SETTINGS, DEFAULT_SCREEN_SHARE_SETTINGS));
    setQualityPresetState(loadSettings(STORAGE_KEYS.QUALITY_PRESET, "high" as QualityPreset));

    // Load user audio controls
    const savedControls = loadSettings<Record<string, UserAudioControl>>(STORAGE_KEYS.USER_AUDIO_CONTROLS, {});
    setUserAudioControlsState(new Map(Object.entries(savedControls)));
  }, []);

  // ============================================================================
  // Camera Settings Methods
  // ============================================================================
  const setCameraSettings = useCallback((settings: Partial<CameraSettings>) => {
    setCameraSettingsState((prev) => {
      const updated = { ...prev, ...settings };
      saveSettings(STORAGE_KEYS.CAMERA_SETTINGS, updated);
      return updated;
    });
    // Mark as custom preset if resolution/framerate changed
    if (settings.resolution || settings.frameRate || settings.videoBitrate) {
      setQualityPresetState("custom");
      saveSettings(STORAGE_KEYS.QUALITY_PRESET, "custom");
    }
  }, []);

  const resetCameraSettings = useCallback(() => {
    setCameraSettingsState(DEFAULT_CAMERA_SETTINGS);
    saveSettings(STORAGE_KEYS.CAMERA_SETTINGS, DEFAULT_CAMERA_SETTINGS);
  }, []);

  // ============================================================================
  // Audio Settings Methods
  // ============================================================================
  const setAudioSettings = useCallback((settings: Partial<AudioSettings>) => {
    setAudioSettingsState((prev) => {
      const updated = { ...prev, ...settings };
      saveSettings(STORAGE_KEYS.AUDIO_SETTINGS, updated);
      return updated;
    });
  }, []);

  const resetAudioSettings = useCallback(() => {
    setAudioSettingsState(DEFAULT_AUDIO_SETTINGS);
    saveSettings(STORAGE_KEYS.AUDIO_SETTINGS, DEFAULT_AUDIO_SETTINGS);
  }, []);

  // ============================================================================
  // Screen Share Settings Methods
  // ============================================================================
  const setScreenShareSettings = useCallback((settings: Partial<ScreenShareSettings>) => {
    setScreenShareSettingsState((prev) => {
      const updated = { ...prev, ...settings };
      saveSettings(STORAGE_KEYS.SCREEN_SHARE_SETTINGS, updated);
      return updated;
    });
  }, []);

  const resetScreenShareSettings = useCallback(() => {
    setScreenShareSettingsState(DEFAULT_SCREEN_SHARE_SETTINGS);
    saveSettings(STORAGE_KEYS.SCREEN_SHARE_SETTINGS, DEFAULT_SCREEN_SHARE_SETTINGS);
  }, []);

  // ============================================================================
  // Quality Preset Methods
  // ============================================================================
  const setQualityPreset = useCallback((preset: QualityPreset) => {
    setQualityPresetState(preset);
    saveSettings(STORAGE_KEYS.QUALITY_PRESET, preset);

    if (preset !== "custom") {
      const config = QUALITY_PRESETS[preset];
      setCameraSettingsState((prev) => {
        const updated = {
          ...prev,
          resolution: config.resolution,
          frameRate: config.frameRate,
          videoBitrate: config.videoBitrate,
        };
        saveSettings(STORAGE_KEYS.CAMERA_SETTINGS, updated);
        return updated;
      });
      setAudioSettingsState((prev) => {
        const updated = { ...prev, bitrate: config.audioBitrate };
        saveSettings(STORAGE_KEYS.AUDIO_SETTINGS, updated);
        return updated;
      });
    }
  }, []);

  // ============================================================================
  // User Audio Control Methods (mute others)
  // ============================================================================
  const setUserVolume = useCallback((oderId: string, volume: number) => {
    setUserAudioControlsState((prev) => {
      const updated = new Map(prev);
      const existing = updated.get(oderId) || { oderId, volume: 100, muted: false };
      updated.set(oderId, { ...existing, volume: Math.max(0, Math.min(200, volume)) });
      saveSettings(STORAGE_KEYS.USER_AUDIO_CONTROLS, Object.fromEntries(updated));
      return updated;
    });
  }, []);

  const setUserMuted = useCallback((oderId: string, muted: boolean) => {
    setUserAudioControlsState((prev) => {
      const updated = new Map(prev);
      const existing = updated.get(oderId) || { oderId, volume: 100, muted: false };
      updated.set(oderId, { ...existing, muted });
      saveSettings(STORAGE_KEYS.USER_AUDIO_CONTROLS, Object.fromEntries(updated));
      return updated;
    });
  }, []);

  const toggleUserMuted = useCallback((oderId: string) => {
    setUserAudioControlsState((prev) => {
      const updated = new Map(prev);
      const existing = updated.get(oderId) || { oderId, volume: 100, muted: false };
      updated.set(oderId, { ...existing, muted: !existing.muted });
      saveSettings(STORAGE_KEYS.USER_AUDIO_CONTROLS, Object.fromEntries(updated));
      return updated;
    });
  }, []);

  const muteAllUsers = useCallback(() => {
    setUserAudioControlsState((prev) => {
      const updated = new Map(prev);
      updated.forEach((control, key) => {
        updated.set(key, { ...control, muted: true });
      });
      saveSettings(STORAGE_KEYS.USER_AUDIO_CONTROLS, Object.fromEntries(updated));
      return updated;
    });
  }, []);

  const unmuteAllUsers = useCallback(() => {
    setUserAudioControlsState((prev) => {
      const updated = new Map(prev);
      updated.forEach((control, key) => {
        updated.set(key, { ...control, muted: false });
      });
      saveSettings(STORAGE_KEYS.USER_AUDIO_CONTROLS, Object.fromEntries(updated));
      return updated;
    });
  }, []);

  const getUserAudioControl = useCallback(
    (oderId: string): UserAudioControl => {
      return userAudioControls.get(oderId) || { oderId, volume: 100, muted: false };
    },
    [userAudioControls]
  );

  // ============================================================================
  // Build Constraints Helpers
  // ============================================================================
  const getVideoConstraints = useCallback(() => {
    return buildVideoConstraints(cameraSettings);
  }, [cameraSettings]);

  const getAudioConstraints = useCallback(() => {
    return buildAudioConstraints(audioSettings);
  }, [audioSettings]);

  const getScreenShareConstraints = useCallback(() => {
    return buildScreenShareConstraints(screenShareSettings);
  }, [screenShareSettings]);

  // ============================================================================
  // Return
  // ============================================================================
  return {
    // Camera
    cameraSettings,
    setCameraSettings,
    resetCameraSettings,
    getVideoConstraints,

    // Audio
    audioSettings,
    setAudioSettings,
    resetAudioSettings,
    getAudioConstraints,

    // Screen Share
    screenShareSettings,
    setScreenShareSettings, 
    resetScreenShareSettings,
    getScreenShareConstraints,

    // Quality Preset
    qualityPreset,
    setQualityPreset,

    // User Audio Controls
    userAudioControls,
    setUserVolume,
    setUserMuted,
    toggleUserMuted,
    muteAllUsers,
    unmuteAllUsers,
    getUserAudioControl,
  };
}

export type UseMediaSettingsReturn = ReturnType<typeof useMediaSettings>;
