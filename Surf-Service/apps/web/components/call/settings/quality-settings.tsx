"use client";

import React, { useCallback } from "react";
import { Label } from "@surf/ui/components/label";
import { cn } from "@surf/ui/lib/utils";
import { FiZap, FiActivity, FiTrendingUp, FiStar, FiSettings } from "react-icons/fi";
import {
  type QualityPreset,
  QUALITY_PRESETS,
  VIDEO_RESOLUTIONS,
} from "@/lib/media-settings";

interface QualitySettingsProps {
  preset: QualityPreset;
  onPresetChange: (preset: QualityPreset) => void;
  className?: string;
}

const presetIcons: Record<Exclude<QualityPreset, "custom">, React.ReactNode> = {
  low: <FiZap className="h-5 w-5" />,
  medium: <FiActivity className="h-5 w-5" />,
  high: <FiTrendingUp className="h-5 w-5" />,
  ultra: <FiStar className="h-5 w-5" />,
};

export function QualitySettings({
  preset,
  onPresetChange,
  className,
}: QualitySettingsProps) {
  const handlePresetSelect = useCallback(
    (selectedPreset: QualityPreset) => {
      onPresetChange(selectedPreset);
    },
    [onPresetChange]
  );

  return (
    <div className={cn("space-y-4", className)}>
      <Label className="text-sm font-medium">Quality Preset</Label>

      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(QUALITY_PRESETS) as Exclude<QualityPreset, "custom">[]).map((presetKey) => {
          const config = QUALITY_PRESETS[presetKey];
          const isSelected = preset === presetKey;

          return (
            <button
              key={presetKey}
              type="button"
              onClick={() => handlePresetSelect(presetKey)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
                isSelected
                  ? "border-primary-blue bg-primary-blue/10 ring-2 ring-primary-blue/20"
                  : "border-border hover:border-primary-blue/50 hover:bg-muted/50"
              )}
            >
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "rounded-lg p-2",
                    isSelected ? "bg-primary-blue/20 text-primary-blue" : "bg-muted text-muted-foreground"
                  )}
                >
                  {presetIcons[presetKey]}
                </div>
                <div>
                  <p className={cn("font-medium", isSelected && "text-primary-blue")}>
                    {config.label}
                  </p>
                  <p className="text-xs text-muted-foreground">{config.description}</p>
                </div>
              </div>

              <div className="mt-2 w-full space-y-1 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Resolution</span>
                  <span className="font-medium">{VIDEO_RESOLUTIONS[config.resolution].label}</span>
                </div>
                <div className="flex justify-between">
                  <span>Frame Rate</span>
                  <span className="font-medium">{config.frameRate} fps</span>
                </div>
                <div className="flex justify-between">
                  <span>Video Bitrate</span>
                  <span className="font-medium">{(config.videoBitrate / 1_000_000).toFixed(1)} Mbps</span>
                </div>
                <div className="flex justify-between">
                  <span>Audio Bitrate</span>
                  <span className="font-medium">{config.audioBitrate / 1000} kbps</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom preset indicator */}
      {preset === "custom" && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
          <FiSettings className="h-4 w-4 text-amber-500" />
          <p className="text-sm text-amber-600 dark:text-amber-400">
            Custom settings applied. Select a preset to reset.
          </p>
        </div>
      )}
    </div>
  );
}
