"use client";

import React, { useCallback } from "react";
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
import { FiMonitor, FiRefreshCw, FiVolume2, FiFilm, FiType } from "react-icons/fi";
import {
  type VideoResolution,
  type FrameRate,
  type ScreenShareSettings as ScreenShareSettingsType,
  type ScreenShareContentHint,
  VIDEO_RESOLUTIONS,
  FRAME_RATES,
  SCREEN_SHARE_CONTENT_HINTS,
} from "@/lib/media-settings";

interface ScreenShareSettingsProps {
  settings: ScreenShareSettingsType;
  onSettingsChange: (settings: Partial<ScreenShareSettingsType>) => void;
  onReset?: () => void;
  className?: string;
}

export function ScreenShareSettings({
  settings,
  onSettingsChange,
  onReset,
  className,
}: ScreenShareSettingsProps) {
  const handleResolutionChange = useCallback(
    (resolution: VideoResolution) => {
      const config = VIDEO_RESOLUTIONS[resolution];
      onSettingsChange({
        resolution,
        videoBitrate: Math.max(config.bitrate, settings.videoBitrate),
      });
    },
    [onSettingsChange, settings.videoBitrate]
  );

  const handleFrameRateChange = useCallback(
    (frameRate: string) => {
      onSettingsChange({ frameRate: parseInt(frameRate) as FrameRate });
    },
    [onSettingsChange]
  );

  const handleContentHintChange = useCallback(
    (contentHint: ScreenShareContentHint) => {
      // Adjust frame rate based on content hint
      let suggestedFrameRate = settings.frameRate;
      if (contentHint === "motion") {
        suggestedFrameRate = Math.max(30, settings.frameRate) as FrameRate;
      } else if (contentHint === "text") {
        suggestedFrameRate = Math.min(15, settings.frameRate) as FrameRate;
      }
      onSettingsChange({ contentHint, frameRate: suggestedFrameRate });
    },
    [onSettingsChange, settings.frameRate]
  );

  const handleSystemAudioChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ systemAudio: checked });
    },
    [onSettingsChange]
  );

  const handleBitrateChange = useCallback(
    (value: number[]) => {
      const bitrate = value[0] ?? 8;
      onSettingsChange({ videoBitrate: bitrate * 1_000_000 });
    },
    [onSettingsChange]
  );

  const bitrateMbps = settings.videoBitrate / 1_000_000;

  const getContentHintIcon = (hint: ScreenShareContentHint) => {
    switch (hint) {
      case "motion":
        return <FiFilm className="h-4 w-4" />;
      case "detail":
        return <FiMonitor className="h-4 w-4" />;
      case "text":
        return <FiType className="h-4 w-4" />;
    }
  };

  return (
    <div className={cn("space-y-6", className)}>
      {/* Info Banner */}
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex items-start gap-3">
          <FiMonitor className="mt-0.5 h-5 w-5 text-primary-blue" />
          <div>
            <p className="text-sm font-medium">Screen Share Settings</p>
            <p className="text-xs text-muted-foreground mt-1">
              Configure quality and performance for screen sharing. Higher settings require more bandwidth.
            </p>
          </div>
        </div>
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
        <p className="text-xs text-muted-foreground">
          {settings.contentHint === "motion"
            ? "Higher frame rate recommended for video content"
            : settings.contentHint === "text"
            ? "Lower frame rate saves bandwidth for static content"
            : "Balanced for general screen sharing"}
        </p>
      </div>

      {/* Content Type Hint */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Content Type</Label>
        <div className="grid grid-cols-3 gap-2">
          {SCREEN_SHARE_CONTENT_HINTS.map((hint) => (
            <button
              key={hint.value}
              type="button"
              onClick={() => handleContentHintChange(hint.value)}
              className={cn(
                "flex flex-col items-center gap-2 rounded-lg border p-3 transition-all",
                settings.contentHint === hint.value
                  ? "border-primary-blue bg-primary-blue/10 text-primary-blue"
                  : "border-border hover:border-primary-blue/50 hover:bg-muted/50"
              )}
            >
              {getContentHintIcon(hint.value)}
              <span className="text-xs font-medium">{hint.label}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {SCREEN_SHARE_CONTENT_HINTS.find((h) => h.value === settings.contentHint)?.description}
        </p>
      </div>

      {/* Video Bitrate */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium">Screen Share Bitrate</Label>
          <span className="text-sm text-muted-foreground">{bitrateMbps.toFixed(1)} Mbps</span>
        </div>
        <Slider
          value={[bitrateMbps]}
          min={1}
          max={15}
          step={0.5}
          onValueChange={handleBitrateChange}
          className="w-full"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>1 Mbps</span>
          <span>15 Mbps</span>
        </div>
      </div>

      {/* System Audio */}
      <div className="flex items-center justify-between rounded-lg border border-border p-4">
        <div className="flex items-center gap-3">
          <FiVolume2 className="h-5 w-5 text-muted-foreground" />
          <div className="space-y-0.5">
            <Label className="text-sm font-medium">System Audio</Label>
            <p className="text-xs text-muted-foreground">
              Share audio from your computer (browser support varies)
            </p>
          </div>
        </div>
        <Switch
          checked={settings.systemAudio}
          onCheckedChange={handleSystemAudioChange}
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
