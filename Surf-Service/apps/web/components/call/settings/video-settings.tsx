"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@surf/ui/components/button";
import { Label } from "@surf/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@surf/ui/components/select";
import { Slider } from "@surf/ui/components/slider";
import { Switch } from "@surf/ui/components/switch";
import { cn } from "@surf/ui/lib/utils";
import { FiCamera, FiRefreshCw, FiCheck, FiMonitor } from "react-icons/fi";
import {
  type VideoResolution,
  type FrameRate,
  type CameraSettings,
  VIDEO_RESOLUTIONS,
  FRAME_RATES,
  DEFAULT_CAMERA_SETTINGS,
  buildVideoConstraints,
} from "@/lib/media-settings";

interface VideoSettingsProps {
  settings: CameraSettings;
  onSettingsChange: (settings: Partial<CameraSettings>) => void;
  onReset?: () => void;
  videoDevices: readonly MediaDeviceInfo[];
  className?: string;
  showPreview?: boolean;
}

export function VideoSettings({
  settings,
  onSettingsChange,
  onReset,
  videoDevices,
  className,
  showPreview = true,
}: VideoSettingsProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start preview stream
  const startPreview = useCallback(async () => {
    if (!showPreview) return;

    setIsLoading(true);
    setError(null);

    try {
      // Stop existing stream
      if (previewStream) {
        previewStream.getTracks().forEach((track) => track.stop());
      }

      const constraints = buildVideoConstraints(settings);
      const stream = await navigator.mediaDevices.getUserMedia({ video: constraints });
      setPreviewStream(stream);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Failed to start preview:", err);
      setError("Failed to access camera. Please check permissions.");
    } finally {
      setIsLoading(false);
    }
  }, [settings, showPreview, previewStream]);

  // Start preview on mount and when settings change
  useEffect(() => {
    if (showPreview) {
      const timer = setTimeout(() => {
        startPreview();
      }, 300); // Debounce
      return () => clearTimeout(timer);
    }
  }, [settings.deviceId, settings.resolution, settings.frameRate, showPreview]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (previewStream) {
        previewStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleDeviceChange = useCallback(
    (deviceId: string) => {
      onSettingsChange({ deviceId });
    },
    [onSettingsChange]
  );

  const handleResolutionChange = useCallback(
    (resolution: VideoResolution) => {
      const config = VIDEO_RESOLUTIONS[resolution];
      onSettingsChange({
        resolution,
        videoBitrate: config.bitrate,
      });
    },
    [onSettingsChange]
  );

  const handleFrameRateChange = useCallback(
    (frameRate: string) => {
      onSettingsChange({ frameRate: parseInt(frameRate) as FrameRate });
    },
    [onSettingsChange]
  );

  const handleBitrateChange = useCallback(
    (value: number[]) => {
      const bitrate = value[0] ?? 2;
      onSettingsChange({ videoBitrate: bitrate * 1_000_000 });
    },
    [onSettingsChange]
  );

  const handleFacingModeChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ facingMode: checked ? "environment" : "user" });
    },
    [onSettingsChange]
  );

  const bitrateMbps = settings.videoBitrate / 1_000_000;

  return (
    <div className={cn("space-y-6", className)}>
      {/* Preview */}
      {showPreview && (
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-muted/30">
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80">
              <FiRefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 p-4 text-center">
              <FiCamera className="h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button variant="outline" size="sm" onClick={startPreview} className="mt-2">
                Retry
              </Button>
            </div>
          )}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn(
              "h-full w-full object-cover",
              (isLoading || error) && "opacity-0"
            )}
          />
          {/* Resolution badge */}
          <div className="absolute bottom-2 right-2 rounded-md bg-background/90 px-2 py-1 text-xs font-medium">
            {VIDEO_RESOLUTIONS[settings.resolution].label} @ {settings.frameRate}fps
          </div>
        </div>
      )}

      {/* Camera Selection */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2 text-sm font-medium">
          <FiCamera className="h-4 w-4" />
          Camera
        </Label>
        <Select value={settings.deviceId} onValueChange={handleDeviceChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select camera" />
          </SelectTrigger>
          <SelectContent>
            {videoDevices.length === 0 ? (
              <SelectItem value="none" disabled>
                No cameras found
              </SelectItem>
            ) : (
              videoDevices.map((device) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Camera ${device.deviceId.slice(0, 8)}...`}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {/* Resolution */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2 text-sm font-medium">
          <FiMonitor className="h-4 w-4" />
          Resolution
        </Label>
        <Select value={settings.resolution} onValueChange={handleResolutionChange}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(VIDEO_RESOLUTIONS) as VideoResolution[]).map((res) => (
              <SelectItem key={res} value={res}>
                <div className="flex items-center justify-between gap-4">
                  <span>{VIDEO_RESOLUTIONS[res].label}</span>
                  <span className="text-xs text-muted-foreground">
                    {VIDEO_RESOLUTIONS[res].width}x{VIDEO_RESOLUTIONS[res].height}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Frame Rate */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Frame Rate</Label>
        <Select value={settings.frameRate.toString()} onValueChange={handleFrameRateChange}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FRAME_RATES.map((fr) => (
              <SelectItem key={fr.value} value={fr.value.toString()}>
                {fr.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Video Bitrate */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium">Video Bitrate</Label>
          <span className="text-sm text-muted-foreground">{bitrateMbps.toFixed(1)} Mbps</span>
        </div>
        <Slider
          value={[bitrateMbps]}
          min={0.5}
          max={10}
          step={0.5}
          onValueChange={handleBitrateChange}
          className="w-full"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>0.5 Mbps</span>
          <span>10 Mbps</span>
        </div>
      </div>

      {/* Facing Mode (for mobile) */}
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <Label className="text-sm font-medium">Use Rear Camera</Label>
          <p className="text-xs text-muted-foreground">Switch to back-facing camera</p>
        </div>
        <Switch
          checked={settings.facingMode === "environment"}
          onCheckedChange={handleFacingModeChange}
        />
      </div>

      {/* Reset Button */}
      {onReset && (
        <Button
          variant="outline"
          size="sm"
          onClick={onReset}
          className="w-full"
        >
          <FiRefreshCw className="mr-2 h-4 w-4" />
          Reset to Defaults
        </Button>
      )}
    </div>
  );
}
