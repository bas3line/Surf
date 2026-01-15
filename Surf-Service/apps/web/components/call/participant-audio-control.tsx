"use client";

import React, { useCallback, useRef, useEffect } from "react";
import { Button } from "@surf/ui/components/button";
import { Slider } from "@surf/ui/components/slider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@surf/ui/components/popover";
import { cn } from "@surf/ui/lib/utils";
import { FiVolume2, FiVolumeX, FiVolume1 } from "react-icons/fi";
import type { UserAudioControl } from "@/lib/media-settings";

interface ParticipantAudioControlProps {
  oderId: string;
  displayName?: string;
  audioControl: UserAudioControl;
  onVolumeChange: (oderId: string, volume: number) => void;
  onMutedChange: (oderId: string, muted: boolean) => void;
  audioElement?: HTMLAudioElement | null;
  className?: string;
  showLabel?: boolean;
  variant?: "icon" | "full";
}

export function ParticipantAudioControl({
  oderId,
  displayName,
  audioControl,
  onVolumeChange,
  onMutedChange,
  audioElement,
  className,
  showLabel = false,
  variant = "icon",
}: ParticipantAudioControlProps) {
  const { volume, muted } = audioControl;

  // Apply volume to audio element (clamp to [0, 1] range)
  // Volume slider goes 0-200 for boost, but audio element only accepts 0-1
  useEffect(() => {
    if (audioElement) {
      const normalizedVolume = Math.min(1, Math.max(0, volume / 100));
      audioElement.volume = muted ? 0 : normalizedVolume;
      audioElement.muted = muted;
    }
  }, [audioElement, volume, muted]);

  const handleVolumeChange = useCallback(
    (value: number[]) => {
      const newVolume = value[0] ?? 0;
      onVolumeChange(oderId, newVolume);
      // If unmuting via slider, set muted to false
      if (muted && newVolume > 0) {
        onMutedChange(oderId, false);
      }
    },
    [oderId, onVolumeChange, onMutedChange, muted]
  );

  const handleToggleMute = useCallback(() => {
    onMutedChange(oderId, !muted);
  }, [oderId, onMutedChange, muted]);

  const VolumeIcon = muted || volume === 0 ? FiVolumeX : volume < 50 ? FiVolume1 : FiVolume2;

  if (variant === "full") {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleToggleMute}
          className={cn(
            "h-8 w-8 shrink-0",
            muted && "text-destructive"
          )}
        >
          <VolumeIcon className="h-4 w-4" />
        </Button>

        <div className="flex-1">
          {showLabel && displayName && (
            <p className="mb-1 text-xs font-medium truncate">{displayName}</p>
          )}
          <Slider
            value={[muted ? 0 : volume]}
            min={0}
            max={200}
            step={5}
            onValueChange={handleVolumeChange}
            className="w-full"
          />
        </div>

        <span className="text-xs text-muted-foreground w-10 text-right">
          {muted ? "Muted" : `${volume}%`}
        </span>
      </div>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "h-7 w-7 shrink-0",
            muted && "text-destructive",
            className
          )}
        >
          <VolumeIcon className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-3" align="start">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium truncate">
              {displayName || `User ${oderId.slice(0, 8)}`}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleToggleMute}
              className={cn("h-7 px-2", muted && "text-destructive")}
            >
              {muted ? "Unmute" : "Mute"}
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <VolumeIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Slider
              value={[muted ? 0 : volume]}
              min={0}
              max={200}
              step={5}
              onValueChange={handleVolumeChange}
              className="flex-1"
            />
            <span className="text-xs text-muted-foreground w-10 text-right">
              {muted ? "0%" : `${volume}%`}
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            Adjust volume (0-200%) or mute this participant for yourself only.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Bulk audio controls for all participants
interface BulkAudioControlsProps {
  onMuteAll: () => void;
  onUnmuteAll: () => void;
  participantCount: number;
  className?: string;
}

export function BulkAudioControls({
  onMuteAll,
  onUnmuteAll,
  participantCount,
  className,
}: BulkAudioControlsProps) {
  if (participantCount === 0) return null;

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button
        variant="outline"
        size="sm"
        onClick={onMuteAll}
        className="gap-1.5"
      >
        <FiVolumeX className="h-3.5 w-3.5" />
        Mute All
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={onUnmuteAll}
        className="gap-1.5"
      >
        <FiVolume2 className="h-3.5 w-3.5" />
        Unmute All
      </Button>
    </div>
  );
}
