/**
 * Media Settings Types and Constants
 * Centralized configuration for camera, screen share, and bitrate settings
 */

// ============================================================================
// Video Resolution Presets
// ============================================================================

export type VideoResolution = "480p" | "720p" | "1080p" | "1440p" | "4k";

export interface ResolutionConfig {
  width: number;
  height: number;
  label: string;
  bitrate: number; // Default bitrate in bps
}

export const VIDEO_RESOLUTIONS: Record<VideoResolution, ResolutionConfig> = {
  "480p": { width: 854, height: 480, label: "480p (SD)", bitrate: 1_500_000 },
  "720p": { width: 1280, height: 720, label: "720p (HD)", bitrate: 2_500_000 },
  "1080p": { width: 1920, height: 1080, label: "1080p (Full HD)", bitrate: 4_000_000 },
  "1440p": { width: 2560, height: 1440, label: "1440p (2K)", bitrate: 6_000_000 },
  "4k": { width: 3840, height: 2160, label: "4K (Ultra HD)", bitrate: 10_000_000 },
};

// ============================================================================
// Frame Rate Presets
// ============================================================================

export type FrameRate = 15 | 24 | 30 | 60;

export const FRAME_RATES: { value: FrameRate; label: string }[] = [
  { value: 15, label: "15 fps (Low)" },
  { value: 24, label: "24 fps (Cinema)" },
  { value: 30, label: "30 fps (Standard)" },
  { value: 60, label: "60 fps (Smooth)" },
];

// ============================================================================
// Audio Settings
// ============================================================================

export type AudioBitrate = 32000 | 64000 | 128000 | 256000;

export const AUDIO_BITRATES: { value: AudioBitrate; label: string }[] = [
  { value: 32000, label: "32 kbps (Low)" },
  { value: 64000, label: "64 kbps (Standard)" },
  { value: 128000, label: "128 kbps (High)" },
  { value: 256000, label: "256 kbps (Studio)" },
];

// ============================================================================
// Quality Presets
// ============================================================================

export type QualityPreset = "low" | "medium" | "high" | "ultra" | "custom";

export interface QualityPresetConfig {
  label: string;
  description: string;
  resolution: VideoResolution;
  frameRate: FrameRate;
  videoBitrate: number;
  audioBitrate: AudioBitrate;
}

export const QUALITY_PRESETS: Record<Exclude<QualityPreset, "custom">, QualityPresetConfig> = {
  low: {
    label: "Low",
    description: "Best for slow connections",
    resolution: "480p",
    frameRate: 15,
    videoBitrate: 500_000,
    audioBitrate: 32000,
  },
  medium: {
    label: "Medium",
    description: "Balanced quality and bandwidth",
    resolution: "720p",
    frameRate: 30,
    videoBitrate: 1_500_000,
    audioBitrate: 64000,
  },
  high: {
    label: "High",
    description: "Great for good connections",
    resolution: "1080p",
    frameRate: 30,
    videoBitrate: 4_000_000,
    audioBitrate: 128000,
  },
  ultra: {
    label: "Ultra",
    description: "Maximum quality",
    resolution: "1080p",
    frameRate: 60,
    videoBitrate: 6_000_000,
    audioBitrate: 256000,
  },
};

// ============================================================================
// Camera Settings Interface
// ============================================================================

export interface CameraSettings {
  deviceId: string;
  resolution: VideoResolution;
  frameRate: FrameRate;
  facingMode: "user" | "environment";
  videoBitrate: number;
}

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  deviceId: "",
  resolution: "1080p",
  frameRate: 30,
  facingMode: "user",
  videoBitrate: 4_000_000,
};

// ============================================================================
// Screen Share Settings Interface
// ============================================================================

export type ScreenShareContentHint = "motion" | "detail" | "text";

export interface ScreenShareSettings {
  resolution: VideoResolution;
  frameRate: FrameRate;
  contentHint: ScreenShareContentHint;
  systemAudio: boolean;
  videoBitrate: number;
}

export const DEFAULT_SCREEN_SHARE_SETTINGS: ScreenShareSettings = {
  resolution: "1080p",
  frameRate: 30,
  contentHint: "detail",
  systemAudio: false,
  videoBitrate: 6_000_000,
};

export const SCREEN_SHARE_CONTENT_HINTS: { value: ScreenShareContentHint; label: string; description: string }[] = [
  { value: "motion", label: "Motion", description: "Best for video playback" },
  { value: "detail", label: "Detail", description: "Best for text and images" },
  { value: "text", label: "Text", description: "Optimized for text readability" },
];

// ============================================================================
// Audio Settings Interface
// ============================================================================

export interface AudioSettings {
  deviceId: string;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  sampleRate: 16000 | 44100 | 48000;
  channelCount: 1 | 2;
  bitrate: AudioBitrate;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  deviceId: "",
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  sampleRate: 48000,
  channelCount: 2,
  bitrate: 128000,
};

// ============================================================================
// Per-User Audio Control (Mute Others)
// ============================================================================

export interface UserAudioControl {
  oderId: string;
  volume: number; // 0-200 (percentage)
  muted: boolean;
}

// ============================================================================
// Network Quality
// ============================================================================

export type NetworkQuality = "excellent" | "good" | "fair" | "poor" | "unknown";

export interface NetworkStats {
  quality: NetworkQuality;
  bitrate: number;
  packetLoss: number;
  latency: number;
  jitter: number;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Build video constraints from camera settings
 */
export function buildVideoConstraints(settings: CameraSettings): MediaTrackConstraints {
  const resolution = VIDEO_RESOLUTIONS[settings.resolution];
  return {
    deviceId: settings.deviceId ? { exact: settings.deviceId } : undefined,
    width: { ideal: resolution.width, max: resolution.width },
    height: { ideal: resolution.height, max: resolution.height },
    frameRate: { ideal: settings.frameRate, max: settings.frameRate },
    facingMode: settings.facingMode,
  };
}

/**
 * Build audio constraints from audio settings
 */
export function buildAudioConstraints(settings: AudioSettings): MediaTrackConstraints {
  return {
    deviceId: settings.deviceId ? { exact: settings.deviceId } : undefined,
    echoCancellation: settings.echoCancellation,
    noiseSuppression: settings.noiseSuppression,
    autoGainControl: settings.autoGainControl,
    sampleRate: settings.sampleRate,
    channelCount: settings.channelCount,
  };
}

/**
 * Build screen share constraints from settings
 */
export function buildScreenShareConstraints(settings: ScreenShareSettings): DisplayMediaStreamOptions {
  const resolution = VIDEO_RESOLUTIONS[settings.resolution];
  return {
    video: {
      width: { ideal: resolution.width, max: resolution.width },
      height: { ideal: resolution.height, max: resolution.height },
      frameRate: { ideal: settings.frameRate, max: settings.frameRate },
    },
    audio: settings.systemAudio,
  };
}

/**
 * Get encoding parameters for WebRTC sender
 */
export function getEncodingParameters(settings: { videoBitrate: number; frameRate: FrameRate }): RTCRtpEncodingParameters[] {
  return [
    {
      maxBitrate: settings.videoBitrate,
      maxFramerate: settings.frameRate,
    },
  ];
}

/**
 * Calculate quality from network stats
 */
export function calculateNetworkQuality(stats: Partial<NetworkStats>): NetworkQuality {
  const { packetLoss = 0, latency = 0, jitter = 0 } = stats;

  if (packetLoss > 10 || latency > 500 || jitter > 100) return "poor";
  if (packetLoss > 5 || latency > 300 || jitter > 50) return "fair";
  if (packetLoss > 2 || latency > 150 || jitter > 30) return "good";
  return "excellent";
}

// ============================================================================
// Local Storage Keys
// ============================================================================

export const STORAGE_KEYS = {
  CAMERA_SETTINGS: "surf:media:camera",
  AUDIO_SETTINGS: "surf:media:audio",
  SCREEN_SHARE_SETTINGS: "surf:media:screenshare",
  USER_AUDIO_CONTROLS: "surf:media:user-audio",
  QUALITY_PRESET: "surf:media:quality-preset",
} as const;

/**
 * Save settings to localStorage
 */
export function saveSettings<T>(key: string, settings: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch (e) {
    console.warn("Failed to save settings:", e);
  }
}

/**
 * Load settings from localStorage
 */
export function loadSettings<T>(key: string, defaultValue: T): T {
  if (typeof window === "undefined") return defaultValue;
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return defaultValue;
    return { ...defaultValue, ...JSON.parse(stored) };
  } catch (e) {
    console.warn("Failed to load settings:", e);
    return defaultValue;
  }
}
