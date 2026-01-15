"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@surf/ui/components/dialog";
import { Button } from "@surf/ui/components/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@surf/ui/components/tabs";
import { ScrollArea } from "@surf/ui/components/scroll-area";
import { cn } from "@surf/ui/lib/utils";
import { FiSettings, FiCamera, FiMic, FiMonitor, FiSliders } from "react-icons/fi";
import { VideoSettings } from "./video-settings";
import { AudioSettings } from "./audio-settings";
import { ScreenShareSettings } from "./screen-share-settings";
import { QualitySettings } from "./quality-settings";
import type { UseMediaSettingsReturn } from "@/hooks/use-media-settings";

interface SettingsDialogProps {
  mediaSettings: UseMediaSettingsReturn;
  videoDevices: readonly MediaDeviceInfo[];
  audioDevices: readonly MediaDeviceInfo[];
  trigger?: React.ReactNode;
  defaultTab?: "video" | "audio" | "screenshare" | "quality";
  className?: string;
}

export function SettingsDialog({
  mediaSettings,
  videoDevices,
  audioDevices,
  trigger,
  defaultTab = "quality",
  className,
}: SettingsDialogProps) {
  const [open, setOpen] = useState(false);

  const {
    cameraSettings,
    setCameraSettings,
    resetCameraSettings,
    audioSettings,
    setAudioSettings,
    resetAudioSettings,
    screenShareSettings,
    setScreenShareSettings,
    resetScreenShareSettings,
    qualityPreset,
    setQualityPreset,
  } = mediaSettings;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className={cn("gap-2", className)}>
            <FiSettings className="h-4 w-4" />
            Settings
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
          <DialogTitle className="flex items-center gap-2">
            <FiSettings className="h-5 w-5" />
            Media Settings
          </DialogTitle>
          <DialogDescription>
            Configure video, audio, and screen sharing preferences
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={defaultTab} className="flex-1">
          <div className="border-b border-border px-6">
            <TabsList className="h-12 bg-transparent gap-4">
              <TabsTrigger
                value="quality"
                className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary-blue rounded-none gap-2"
              >
                <FiSliders className="h-4 w-4" />
                Quality
              </TabsTrigger>
              <TabsTrigger
                value="video"
                className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary-blue rounded-none gap-2"
              >
                <FiCamera className="h-4 w-4" />
                Camera
              </TabsTrigger>
              <TabsTrigger
                value="audio"
                className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary-blue rounded-none gap-2"
              >
                <FiMic className="h-4 w-4" />
                Audio
              </TabsTrigger>
              <TabsTrigger
                value="screenshare"
                className="data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary-blue rounded-none gap-2"
              >
                <FiMonitor className="h-4 w-4" />
                Screen Share
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="h-[calc(85vh-180px)]">
            <div className="p-6">
              <TabsContent value="quality" className="mt-0">
                <QualitySettings
                  preset={qualityPreset}
                  onPresetChange={setQualityPreset}
                />
              </TabsContent>

              <TabsContent value="video" className="mt-0">
                <VideoSettings
                  settings={cameraSettings}
                  onSettingsChange={setCameraSettings}
                  onReset={resetCameraSettings}
                  videoDevices={videoDevices}
                  showPreview={true}
                />
              </TabsContent>

              <TabsContent value="audio" className="mt-0">
                <AudioSettings
                  settings={audioSettings}
                  onSettingsChange={setAudioSettings}
                  onReset={resetAudioSettings}
                  audioDevices={audioDevices}
                  showMeter={true}
                />
              </TabsContent>

              <TabsContent value="screenshare" className="mt-0">
                <ScreenShareSettings
                  settings={screenShareSettings}
                  onSettingsChange={setScreenShareSettings}
                  onReset={resetScreenShareSettings}
                />
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
