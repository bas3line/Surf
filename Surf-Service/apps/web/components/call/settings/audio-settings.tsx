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
import { FiMic, FiRefreshCw, FiVolume2 } from "react-icons/fi";
import {
  type AudioSettings as AudioSettingsType,
  type AudioBitrate,
  AUDIO_BITRATES,
  buildAudioConstraints,
} from "@/lib/media-settings";

interface AudioSettingsProps {
  settings: AudioSettingsType;
  onSettingsChange: (settings: Partial<AudioSettingsType>) => void;
  onReset?: () => void;
  audioDevices: readonly MediaDeviceInfo[];
  className?: string;
  showMeter?: boolean;
}

export function AudioSettings({
  settings,
  onSettingsChange,
  onReset,
  audioDevices,
  className,
  showMeter = true,
}: AudioSettingsProps) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [isTestingAudio, setIsTestingAudio] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyzerRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);

  // Start audio level monitoring
  const startAudioMeter = useCallback(async () => {
    if (!showMeter) return;

    try {
      // Stop existing
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const constraints = buildAudioConstraints(settings);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
      streamRef.current = stream;

      // Create audio context and analyzer
      const audioContext = new AudioContext();
      const analyzer = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);

      analyzer.fftSize = 256;
      analyzer.smoothingTimeConstant = 0.8;
      source.connect(analyzer);

      audioContextRef.current = audioContext;
      analyzerRef.current = analyzer;

      // Start monitoring
      const dataArray = new Uint8Array(analyzer.frequencyBinCount);

      const updateMeter = () => {
        if (!analyzerRef.current) return;

        analyzerRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setAudioLevel(Math.min(100, (average / 128) * 100));

        animationRef.current = requestAnimationFrame(updateMeter);
      };

      updateMeter();
      setIsTestingAudio(true);
    } catch (err) {
      console.error("Failed to start audio meter:", err);
    }
  }, [settings, showMeter]);

  // Stop audio level monitoring
  const stopAudioMeter = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    analyzerRef.current = null;
    setAudioLevel(0);
    setIsTestingAudio(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAudioMeter();
    };
  }, [stopAudioMeter]);

  const handleDeviceChange = useCallback(
    (deviceId: string) => {
      onSettingsChange({ deviceId });
      // Restart meter with new device
      if (isTestingAudio) {
        setTimeout(() => startAudioMeter(), 100);
      }
    },
    [onSettingsChange, isTestingAudio, startAudioMeter]
  );

  const handleBitrateChange = useCallback(
    (bitrate: string) => {
      onSettingsChange({ bitrate: parseInt(bitrate) as AudioBitrate });
    },
    [onSettingsChange]
  );

  const handleEchoCancellationChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ echoCancellation: checked });
    },
    [onSettingsChange]
  );

  const handleNoiseSuppressionChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ noiseSuppression: checked });
    },
    [onSettingsChange]
  );

  const handleAutoGainControlChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ autoGainControl: checked });
    },
    [onSettingsChange]
  );

  const handleSampleRateChange = useCallback(
    (sampleRate: string) => {
      onSettingsChange({ sampleRate: parseInt(sampleRate) as 16000 | 44100 | 48000 });
    },
    [onSettingsChange]
  );

  const handleChannelCountChange = useCallback(
    (checked: boolean) => {
      onSettingsChange({ channelCount: checked ? 2 : 1 });
    },
    [onSettingsChange]
  );

  const toggleAudioMeter = useCallback(() => {
    if (isTestingAudio) {
      stopAudioMeter();
    } else {
      startAudioMeter();
    }
  }, [isTestingAudio, startAudioMeter, stopAudioMeter]);

  return (
    <div className={cn("space-y-6", className)}>
      {/* Microphone Selection */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2 text-sm font-medium">
          <FiMic className="h-4 w-4" />
          Microphone
        </Label>
        <Select value={settings.deviceId} onValueChange={handleDeviceChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select microphone" />
          </SelectTrigger>
          <SelectContent>
            {audioDevices.length === 0 ? (
              <SelectItem value="none" disabled>
                No microphones found
              </SelectItem>
            ) : (
              audioDevices.map((device) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Microphone ${device.deviceId.slice(0, 8)}...`}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {/* Audio Level Meter */}
      {showMeter && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Audio Level</Label>
            <Button
              variant="outline"
              size="sm"
              onClick={toggleAudioMeter}
            >
              {isTestingAudio ? "Stop Test" : "Test Mic"}
            </Button>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full transition-all duration-75 rounded-full",
                audioLevel > 80
                  ? "bg-red-500"
                  : audioLevel > 50
                  ? "bg-yellow-500"
                  : "bg-green-500"
              )}
              style={{ width: `${audioLevel}%` }}
            />
          </div>
          {isTestingAudio && (
            <p className="text-xs text-muted-foreground">
              Speak into your microphone to test the audio level
            </p>
          )}
        </div>
      )}

      {/* Audio Bitrate */}
      <div className="space-y-2">
        <Label className="flex items-center gap-2 text-sm font-medium">
          <FiVolume2 className="h-4 w-4" />
          Audio Quality
        </Label>
        <Select value={settings.bitrate.toString()} onValueChange={handleBitrateChange}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AUDIO_BITRATES.map((br) => (
              <SelectItem key={br.value} value={br.value.toString()}>
                {br.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Sample Rate */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Sample Rate</Label>
        <Select value={settings.sampleRate.toString()} onValueChange={handleSampleRateChange}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="16000">16 kHz (Voice)</SelectItem>
            <SelectItem value="44100">44.1 kHz (CD Quality)</SelectItem>
            <SelectItem value="48000">48 kHz (Studio)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Audio Processing Options */}
      <div className="space-y-4">
        <Label className="text-sm font-medium">Audio Processing</Label>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm">Echo Cancellation</Label>
            <p className="text-xs text-muted-foreground">Removes echo from speakers</p>
          </div>
          <Switch
            checked={settings.echoCancellation}
            onCheckedChange={handleEchoCancellationChange}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm">Noise Suppression</Label>
            <p className="text-xs text-muted-foreground">Reduces background noise</p>
          </div>
          <Switch
            checked={settings.noiseSuppression}
            onCheckedChange={handleNoiseSuppressionChange}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm">Auto Gain Control</Label>
            <p className="text-xs text-muted-foreground">Automatically adjusts volume</p>
          </div>
          <Switch
            checked={settings.autoGainControl}
            onCheckedChange={handleAutoGainControlChange}
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div className="space-y-0.5">
            <Label className="text-sm">Stereo Audio</Label>
            <p className="text-xs text-muted-foreground">Use 2 channels instead of mono</p>
          </div>
          <Switch
            checked={settings.channelCount === 2}
            onCheckedChange={handleChannelCountChange}
          />
        </div>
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
