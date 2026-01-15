import React from "react";
import { useCallContext } from "@/contexts/call-context";
import { useOrigin } from "@/hooks/use-origin";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { Button } from "@surf/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@surf/ui/components/dropdown-menu";
import { Icons } from "@surf/ui/components/icons";
import {
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_ICON,
  useSidebar,
} from "@surf/ui/components/sidebar";
import type { ActiveSection } from "@/lib/types";
import { cn } from "@surf/ui/lib/utils";
import { ReactionsBar } from "@/components/rooms/reactions-bar";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { FiChevronDown, FiMonitor, FiVideoOff, FiMail, FiClock, FiMoreVertical, FiLock, FiUnlock, FiGlobe, FiShield, FiCheck, FiSquare, FiSun, FiMoon, FiSettings } from "react-icons/fi";
import { alertToast } from "@surf/ui/lib/alert-toast";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@surf/ui/components/tooltip";
import { useTheme } from "next-themes";
import { SettingsDialog } from "@/components/call/settings/settings-dialog";
import { NetworkStatsDisplay } from "@/components/call/network-stats";
import type { UseMediaSettingsReturn } from "@/hooks/use-media-settings";

interface ScreenShareOptions {
  resolution: "720p" | "1080p" | "1440p" | "4k";
  frameRate: 15 | 30 | 60;
}

interface MediaControlsProps {
  localStream: MediaStream | null;
  joined: boolean;
  onHangup: () => void;
  onEndCall?: () => void;
  isCreator?: boolean;
  isScreenSharing: boolean;
  onToggleScreenShare: (options?: ScreenShareOptions) => void;
  onUpdateScreenShareQuality?: (options: { resolution?: string; frameRate?: number }) => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  isMicOn: boolean;
  onToggleChat: () => void;
  onToggleParticipants: () => void;
  onToggleRecording: () => void;
  isRecording: boolean;
  onDeviceChange: (type: "video" | "audio", deviceId: string) => void;
  videoDevices: readonly MediaDeviceInfo[];
  audioDevices: readonly MediaDeviceInfo[];
  selectedVideo: string;
  activeSection: ActiveSection | null;
  selectedAudio: string;
  socket: WebSocket | null;
  userId: string;
  isLocked?: boolean;
  onToggleLock?: () => void;
  accessType?: "open" | "request";
  onToggleAccessType?: () => void;
  // AI Transcription
  isAITranscriptionEnabled?: boolean;
  isAITranscriptionActive?: boolean;
  isAITranscriptionPaused?: boolean;
  onToggleAITranscription?: () => void;
  // Screen share stream for preview
  screenStream?: MediaStream | null;
  // Media settings for the settings dialog
  mediaSettings?: UseMediaSettingsReturn;
  // Peer connection for network stats
  peerConnection?: RTCPeerConnection | null;
}

const MediaControlsComponent = ({
  localStream,
  joined,
  onHangup,
  onEndCall,
  isCreator,
  isScreenSharing,
  onToggleScreenShare,
  onUpdateScreenShareQuality,
  onToggleCamera,
  onToggleMic,
  isMicOn,
  onToggleChat,
  onToggleParticipants,
  onToggleRecording,
  isRecording,
  onDeviceChange,
  videoDevices,
  audioDevices,
  selectedVideo,
  activeSection,
  selectedAudio,
  socket,
  userId,
  isLocked = false,
  onToggleLock,
  accessType = "open",
  onToggleAccessType,
  isAITranscriptionEnabled = false,
  isAITranscriptionActive = false,
  isAITranscriptionPaused = false,
  onToggleAITranscription,
  screenStream,
  mediaSettings,
  peerConnection,
}: MediaControlsProps) => {
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [meetingDuration, setMeetingDuration] = useState("00:00");
  const [meetingStartTime] = useState(Date.now());
  const [screenShareOptions, setScreenShareOptions] = useState<ScreenShareOptions>({
    resolution: "1080p",
    frameRate: 30,
  });
  const { state } = useSidebar();
  const {
    state: { isChatOpen, unreadChatCount, callId },
  } = useCallContext();
  const origin = useOrigin();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Handle hydration mismatch for theme
  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  // Keyboard shortcuts
  const { shortcuts } = useKeyboardShortcuts({
    onToggleMic,
    onToggleCamera: () => {
      onToggleCamera();
      setIsCameraOn((prev) => !prev);
    },
    onLeave: onHangup,
    enabled: joined,
  });

  // Meeting duration timer
  useEffect(() => {
    if (!joined) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - meetingStartTime;
      const hours = Math.floor(elapsed / 3600000);
      const minutes = Math.floor((elapsed % 3600000) / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);

      if (hours > 0) {
        setMeetingDuration(
          `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
        );
      } else {
        setMeetingDuration(
          `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
        );
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [joined, meetingStartTime]);

  // Invite via email handler
  const handleInviteViaEmail = useCallback(() => {
    const meetingLink = `${origin}/app/call/${callId}`;
    const subject = encodeURIComponent("Join my meeting");
    const body = encodeURIComponent(
      `You're invited to join a meeting!\n\nClick here to join: ${meetingLink}\n\nOr use Meeting ID: ${callId}`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  }, [origin, callId]);

  useEffect(() => {
    if (localStream) {
      const videoTracks = localStream.getVideoTracks();

      if (videoTracks.length > 0 && videoTracks[0]) {
        setIsCameraOn(videoTracks[0].enabled);
      }
    }
  }, [localStream]);

  const handleToggleCamera = useCallback(() => {
    onToggleCamera();
    setIsCameraOn((prev) => !prev);
  }, [onToggleCamera]);

  const handleDeviceChange = useCallback(
    (type: "video" | "audio", deviceId: string) => {
      onDeviceChange(type, deviceId);
    },
    [onDeviceChange]
  );

  const cameraButtonClassName = useMemo(
    () =>
      cn(
        !isCameraOn &&
          "bg-destructive/10 border-destructive/20 hover:bg-destructive/20 text-destructive"
      ),
    [isCameraOn]
  );

  const micButtonClassName = useMemo(
    () =>
      cn(
        !isMicOn &&
          "bg-destructive/10 border-destructive/20 hover:bg-destructive/20 text-destructive"
      ),
    [isMicOn]
  );

  const screenShareButtonClassName = useMemo(
    () =>
      cn(
        isScreenSharing &&
          "border-primary-blue bg-primary-blue hover:bg-primary-blue/90 text-white"
      ),
    [isScreenSharing]
  );

  const recordingButtonClassName = useMemo(
    () =>
      cn(
        isRecording &&
          "border-destructive bg-destructive hover:bg-destructive/90 animate-pulse"
      ),
    [isRecording]
  );

  const participantsButtonClassName = useMemo(
    () =>
      cn(
        activeSection === "participants" &&
          "border-primary-blue bg-primary-blue/10 text-primary-blue"
      ),
    [activeSection]
  );

  const chatButtonClassName = useMemo(
    () =>
      cn(
        "relative",
        activeSection === "chat" && "border-primary-blue bg-primary-blue/10 text-primary-blue"
      ),
    [activeSection]
  );

  const screenShareIconClassName = useMemo(
    () =>
      cn(
        "size-4 sm:size-5 transition-all duration-300",
        isScreenSharing ? "text-white" : "text-muted-foreground"
      ),
    [isScreenSharing]
  );

  const participantsIconFill = useMemo(
    () => cn(activeSection === "participants" && "fill-primary-blue stroke-primary-blue"),
    [activeSection]
  );

  const chatIconFill = useMemo(
    () => cn(activeSection === "chat" && "fill-primary-blue text-primary-blue"),
    [activeSection]
  );

  const lockButtonClassName = useMemo(
    () =>
      cn(
        isLocked &&
          "border-amber-500 bg-amber-500 hover:bg-amber-600 text-white"
      ),
    [isLocked]
  );

  const accessTypeButtonClassName = useMemo(
    () =>
      cn(
        accessType === "request" &&
          "border-blue-500 bg-blue-500 hover:bg-blue-600 text-white"
      ),
    [accessType]
  );

  // Handle screen share with options
  const handleScreenShareWithOptions = useCallback(() => {
    if (isScreenSharing) {
      onToggleScreenShare();
    } else {
      onToggleScreenShare(screenShareOptions);
    }
  }, [isScreenSharing, onToggleScreenShare, screenShareOptions]);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="fixed bottom-0 left-0 flex h-16 sm:h-20 w-full items-center justify-center bg-background border-t border-border/40 z-50">
        <div
          className="pointer-events-none hidden h-full w-full transition-all duration-300 ease-in-out sm:block"
          style={{
            width: state === "expanded" ? SIDEBAR_WIDTH : SIDEBAR_WIDTH_ICON,
          }}
        />
        <div className="z-50 flex flex-1 items-center justify-between px-2 sm:px-4 md:px-10">
          <div className="hidden sm:flex items-center gap-4">
            <CopyButton />
            {/* Meeting Timer */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg px-3 py-1.5">
              <FiClock className="h-4 w-4" />
              <span className="font-mono">{meetingDuration}</span>
            </div>

            {/* Network Stats - reduced polling frequency */}
            {peerConnection && (
              <NetworkStatsDisplay
                peerConnection={peerConnection}
                showDetails={true}
                pollingInterval={5000}
              />
            )}

            {/* Screen Share Preview Indicator */}
            {isScreenSharing && (
              <div className="flex items-center gap-2 text-sm bg-primary-blue/10 text-primary-blue rounded-lg px-3 py-1.5 border border-primary-blue/20">
                <FiMonitor className="h-4 w-4 animate-pulse" />
                <span className="font-medium">Sharing Screen</span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-center gap-1 sm:gap-2 md:gap-2.5 flex-1 sm:flex-initial overflow-x-auto scrollbar-hide">
            {/* Camera Button with Dropdown */}
            <ControlButton asContainer className={cameraButtonClassName}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className="flex items-center justify-center p-1 cursor-pointer"
                    aria-label={isCameraOn ? "Turn camera off" : "Turn camera on"}
                  >
                    {isCameraOn ? (
                      <Icons.videoIcon className="size-4 sm:size-5" />
                    ) : (
                      <FiVideoOff className="fill-primary-red stroke-primary-red size-4 sm:size-5 transition-all duration-300" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>{isCameraOn ? "Turn camera off" : "Turn camera on"} (V)</p>
                </TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="hidden sm:flex items-center gap-2.5 hover:opacity-70 transition-opacity cursor-pointer"
                    aria-label="Select camera device"
                  >
                    <span className="text-sm font-medium">Camera</span>
                    <FiChevronDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="center"
                  className="bg-popover mb-2 space-y-1 rounded-xl border border-border shadow-lg"
                >
                  {videoDevices.map((device) => (
                    <DropdownMenuItem
                      key={device.deviceId}
                      onClick={() => handleDeviceChange("video", device.deviceId)}
                      className={cn(
                        "cursor-pointer rounded-lg transition-all duration-200",
                        selectedVideo === device.deviceId && "bg-accent"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-sm">
                          {device.label ||
                            `Camera (${device.deviceId.slice(0, 8)}...)`}
                        </span>
                        {selectedVideo === device.deviceId && (
                          <FiCheck className="h-4 w-4 text-primary-blue shrink-0" />
                        )}
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </ControlButton>

            {/* Mic Button with Dropdown */}
            <ControlButton asContainer className={micButtonClassName}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className="flex items-center justify-center p-1 cursor-pointer"
                    aria-label={isMicOn ? "Mute microphone" : "Unmute microphone"}
                  >
                    {isMicOn ? (
                      <Icons.micIcon className="size-4 sm:size-5" />
                    ) : (
                      <Icons.micOffIcon className="size-4 sm:size-5" fill="fill-primary-red" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>{isMicOn ? "Mute microphone" : "Unmute microphone"} (M)</p>
                </TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="hidden sm:flex items-center gap-2.5 hover:opacity-70 transition-opacity cursor-pointer"
                    aria-label="Select microphone device"
                  >
                    <span className="text-sm font-medium">Mic</span>
                    <FiChevronDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="center"
                  className="bg-popover mb-2 space-y-1 rounded-xl border border-border shadow-lg"
                >
                  {audioDevices.map((device) => (
                    <DropdownMenuItem
                      key={device.deviceId}
                      onClick={() => handleDeviceChange("audio", device.deviceId)}
                      className={cn(
                        "cursor-pointer rounded-lg transition-all duration-200",
                        selectedAudio === device.deviceId && "bg-accent"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-sm">
                          {device.label ||
                            `Microphone (${device.deviceId.slice(0, 8)}...)`}
                        </span>
                        {selectedAudio === device.deviceId && (
                          <FiCheck className="h-4 w-4 text-primary-blue shrink-0" />
                        )}
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </ControlButton>

            {/* Screen Share Button with Options */}
            <DropdownMenu>
              <ControlButton asContainer className={cn(screenShareButtonClassName, "hidden sm:flex")}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleScreenShareWithOptions}
                      className="flex items-center justify-center p-1 cursor-pointer"
                      aria-label={isScreenSharing ? "Stop screen share" : "Start screen share"}
                    >
                      <FiMonitor className={screenShareIconClassName} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    <p>{isScreenSharing ? "Stop sharing" : "Share screen"}</p>
                  </TooltipContent>
                </Tooltip>

                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-1 hover:opacity-70 transition-opacity cursor-pointer"
                    aria-label="Screen share options"
                  >
                    <span className={cn("text-sm font-medium", isScreenSharing && "text-white")}>
                      {isScreenSharing ? "Sharing" : "Share"}
                    </span>
                    <FiChevronDown size={14} className={isScreenSharing ? "text-white" : ""} />
                  </button>
                </DropdownMenuTrigger>
              </ControlButton>

              <DropdownMenuContent
                align="center"
                className="bg-popover mb-2 w-56 rounded-xl border border-border shadow-lg"
              >
                {isScreenSharing && (
                  <>
                    <DropdownMenuItem
                      onClick={handleScreenShareWithOptions}
                      className="cursor-pointer rounded-lg bg-destructive text-white hover:bg-destructive/90 justify-center font-medium"
                    >
                      Stop Sharing
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuLabel className="text-xs text-muted-foreground uppercase tracking-wide">
                  Quality
                </DropdownMenuLabel>
                {(["720p", "1080p", "1440p", "4k"] as const).map((res) => (
                  <DropdownMenuItem
                    key={res}
                    onClick={() => {
                      setScreenShareOptions(prev => ({ ...prev, resolution: res }));
                      if (isScreenSharing && onUpdateScreenShareQuality) {
                        onUpdateScreenShareQuality({ resolution: res });
                      }
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg transition-all duration-200",
                      screenShareOptions.resolution === res && "bg-accent"
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm">{res.toUpperCase()}</span>
                      {screenShareOptions.resolution === res && (
                        <FiCheck className="h-4 w-4 text-primary" />
                      )}
                    </div>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-muted-foreground uppercase tracking-wide">
                  Frame Rate
                </DropdownMenuLabel>
                {([15, 30, 60] as const).map((fps) => (
                  <DropdownMenuItem
                    key={fps}
                    onClick={() => {
                      setScreenShareOptions(prev => ({ ...prev, frameRate: fps }));
                      if (isScreenSharing && onUpdateScreenShareQuality) {
                        onUpdateScreenShareQuality({ frameRate: fps });
                      }
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg transition-all duration-200",
                      screenShareOptions.frameRate === fps && "bg-accent"
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm">{fps} FPS</span>
                      {screenShareOptions.frameRate === fps && (
                        <FiCheck className="h-4 w-4 text-primary" />
                      )}
                    </div>
                  </DropdownMenuItem>
                ))}
                {!isScreenSharing && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleScreenShareWithOptions}
                      className="cursor-pointer rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 justify-center font-medium"
                    >
                      Start Sharing
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Recording Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <ControlButton
                  className={recordingButtonClassName}
                  onClick={onToggleRecording}
                >
                  <div
                    className={cn(
                      "size-3 sm:size-4 rounded-full transition-all duration-300",
                      isRecording ? "bg-white" : "bg-primary-red"
                    )}
                  />
                </ControlButton>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>{isRecording ? "Stop recording" : "Start recording"}</p>
              </TooltipContent>
            </Tooltip>

            {/* AI Transcription Button - always show to allow enabling mid-call */}
            {onToggleAITranscription && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <ControlButton
                    className={cn(
                      "hidden sm:flex",
                      isAITranscriptionEnabled && isAITranscriptionActive && !isAITranscriptionPaused
                        ? "border-purple-500 bg-purple-600 hover:bg-purple-700"
                        : isAITranscriptionEnabled && isAITranscriptionPaused
                        ? "border-yellow-500 bg-yellow-600 hover:bg-yellow-700"
                        : isAITranscriptionEnabled
                        ? "border-purple-500/50 bg-purple-500/20 hover:bg-purple-500/30"
                        : ""
                    )}
                    onClick={onToggleAITranscription}
                  >
                    <Icons.aiNotesIcon
                      className={cn(
                        "size-4 sm:size-5",
                        isAITranscriptionEnabled && isAITranscriptionActive && "text-white",
                        isAITranscriptionEnabled && !isAITranscriptionActive && "text-purple-400"
                      )}
                    />
                  </ControlButton>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>
                    {!isAITranscriptionEnabled
                      ? "Enable AI Notes"
                      : isAITranscriptionActive
                      ? isAITranscriptionPaused
                        ? "Resume AI transcription"
                        : "Pause AI transcription"
                      : "Start AI transcription"}
                  </p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Participants Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <ControlButton
                  onClick={onToggleParticipants}
                  className={cn(participantsButtonClassName, "hidden sm:flex")}
                >
                  <Icons.users
                    className="fill-primary-icon size-4 sm:size-5"
                    fill={participantsIconFill}
                  />
                </ControlButton>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>Participants</p>
              </TooltipContent>
            </Tooltip>

            <div className="hidden sm:block">
              <ReactionsBar
                callId={callId || ""}
                socket={socket}
                userId={userId}
              />
            </div>

            {/* Chat Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <ControlButton onClick={onToggleChat} className={chatButtonClassName}>
                  {!isChatOpen && unreadChatCount > 0 ? (
                    <div className="relative">
                      <Icons.gotMessageIcon className="size-4 sm:size-5" />
                      <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary-red text-[10px] text-white flex items-center justify-center font-medium">
                        {unreadChatCount > 9 ? "9+" : unreadChatCount}
                      </span>
                    </div>
                  ) : (
                    <Icons.messageIcon className="size-4 sm:size-5" fill={chatIconFill} />
                  )}
                </ControlButton>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>Chat {unreadChatCount > 0 && `(${unreadChatCount} unread)`}</p>
              </TooltipContent>
            </Tooltip>

            {/* Lock Button */}
            {isCreator && onToggleLock && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <ControlButton
                    onClick={onToggleLock}
                    className={cn(lockButtonClassName, "hidden md:flex")}
                  >
                    {isLocked ? (
                      <FiLock className="size-4 sm:size-5 text-white" />
                    ) : (
                      <FiUnlock className="size-4 sm:size-5" />
                    )}
                  </ControlButton>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>{isLocked ? "Unlock meeting" : "Lock meeting"}</p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Access Type Button */}
            {isCreator && onToggleAccessType && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <ControlButton
                    onClick={onToggleAccessType}
                    className={cn(accessTypeButtonClassName, "hidden md:flex")}
                  >
                    {accessType === "request" ? (
                      <FiShield className="size-4 sm:size-5 text-white" />
                    ) : (
                      <FiGlobe className="size-4 sm:size-5" />
                    )}
                  </ControlButton>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>{accessType === "open" ? "Switch to request-based access" : "Switch to open access"}</p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Hangup Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <ControlButton
                  onClick={onHangup}
                  className="border-primary-red bg-primary-red hover:bg-primary-red/90"
                >
                  <Icons.phoneIcon className="size-4 sm:size-5" fill="fill-white" />
                </ControlButton>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>Leave call (L)</p>
              </TooltipContent>
            </Tooltip>

            {/* End Call Button (Creator only) */}
            {isCreator && onEndCall && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <ControlButton
                    onClick={onEndCall}
                    className="hidden sm:flex border-red-700 bg-red-700 hover:bg-red-800"
                  >
                    <span className="text-xs sm:text-sm font-medium text-white">End</span>
                  </ControlButton>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>End call for everyone</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Right side - Settings, Theme toggle, Email invite and More options */}
          <div className="hidden sm:flex items-center gap-2">
            {/* Media Settings Dialog */}
            {mediaSettings && (
              <SettingsDialog
                mediaSettings={mediaSettings}
                videoDevices={videoDevices}
                audioDevices={audioDevices}
                trigger={
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hover:bg-muted/50"
                      >
                        <FiSettings className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p>Media Settings</p>
                    </TooltipContent>
                  </Tooltip>
                }
              />
            )}

            {/* Theme Toggle Button */}
            {mounted && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={toggleTheme}
                    className="flex items-center justify-center size-9 rounded-lg border border-border/40 bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                  >
                    {theme === "dark" ? (
                      <FiMoon className="size-4" />
                    ) : (
                      <FiSun className="size-4" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p>Switch to {theme === "dark" ? "light" : "dark"} mode</p>
                </TooltipContent>
              </Tooltip>
            )}

            {/* Invite via Email Button */}
            <Button
              onClick={handleInviteViaEmail}
              size="sm"
              variant="ghost"
              className="gap-2 hover:bg-muted/50"
              title="Invite via email"
            >
              <FiMail className="h-4 w-4" />
              <span className="hidden lg:inline">Invite</span>
            </Button>

            {/* More Options Menu with Keyboard Shortcuts */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="hover:bg-muted/50">
                  <FiMoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 bg-popover border border-border shadow-lg rounded-xl">
                <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Keyboard Shortcuts
                </DropdownMenuLabel>
                {shortcuts.map((shortcut) => (
                  <DropdownMenuItem key={shortcut.key} disabled className="text-sm pl-4 justify-between">
                    <span>{shortcut.action}</span>
                    <kbd className="ml-2 px-2 py-0.5 bg-muted rounded text-[10px] font-mono">{shortcut.key}</kbd>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggleTheme} className="cursor-pointer">
                  {theme === "dark" ? (
                    <FiSun className="h-4 w-4 mr-2" />
                  ) : (
                    <FiMoon className="h-4 w-4 mr-2" />
                  )}
                  {theme === "dark" ? "Light mode" : "Dark mode"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleInviteViaEmail} className="cursor-pointer">
                  <FiMail className="h-4 w-4 mr-2" />
                  Invite via email
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div
          className="pointer-events-none h-full w-full duration-500 ease-in-out"
          style={{
            width: isChatOpen ? 500 : 0,
          }}
        />
      </div>
    </TooltipProvider>
  );
};

export const MediaControls = React.memo(MediaControlsComponent);

interface ControlButtonProps {
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  asContainer?: boolean;
  className?: string;
  children?: React.ReactNode;
}

const ControlButton = React.memo(
  React.forwardRef<HTMLButtonElement, ControlButtonProps>(
    ({ className, onClick, children, asContainer = false }, ref) => {
      // When used as a container for multiple interactive elements, render as div
      if (asContainer) {
        return (
          <div
            className={cn(
              "call-control-btn flex min-h-[38px] min-w-[42px] sm:min-h-[46px] sm:min-w-[58px] items-center justify-center gap-1 sm:gap-2.5 rounded-lg border border-border/40 bg-background px-2 sm:px-4 py-2 sm:py-2.5 hover:bg-muted/50",
              className
            )}
          >
            {children}
          </div>
        );
      }

      // Default: render as button for accessibility and proper click handling
      return (
        <button
          ref={ref}
          type="button"
          className={cn(
            "call-control-btn flex min-h-[38px] min-w-[42px] sm:min-h-[46px] sm:min-w-[58px] cursor-pointer items-center justify-center gap-1 sm:gap-2.5 rounded-lg border border-border/40 bg-background px-2 sm:px-4 py-2 sm:py-2.5 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.97]",
            className
          )}
          onClick={onClick}
        >
          {children}
        </button>
      );
    }
  )
);

ControlButton.displayName = "ControlButton";

const CopyButton = React.memo(() => {
  const origin = useOrigin();
  const [copying, setCopying] = useState(false);
  const [copyingCallId, setCopyingCallId] = useState(false);
  const {
    state: { callId },
  } = useCallContext();

  const handleCopyInviteLink = useCallback(() => {
    setCopying(true);
    const url = `${origin}/app/call/${callId}`;
    navigator.clipboard.writeText(url);
    alertToast.success("Invite link copied to clipboard");
    setTimeout(() => {
      setCopying(false);
    }, 2000);
  }, [origin, callId]);

  const handleCopyCallId = useCallback(() => {
    if (callId) {
      setCopyingCallId(true);
      navigator.clipboard.writeText(callId);
      alertToast.success("Call ID copied to clipboard");
      setTimeout(() => {
        setCopyingCallId(false);
      }, 2000);
    }
  }, [callId]);

  return (
    <div className="flex items-center gap-2">
      <Button onClick={handleCopyInviteLink} size="icon" variant="ghost" className="call-control-btn">
        {copying ? (
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            shapeRendering="geometricPrecision"
          >
            <path d="M20 6L9 17l-5-5"></path>
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            shapeRendering="geometricPrecision"
          >
            <path d="M8 17.929H6c-1.105 0-2-.912-2-2.036V5.036C4 3.91 4.895 3 6 3h8c1.105 0 2 .911 2 2.036v1.866m-6 .17h8c1.105 0 2 .91 2 2.035v10.857C20 21.09 19.105 22 18 22h-8c-1.105 0-2-.911-2-2.036V9.107c0-1.124.895-2.036 2-2.036z"></path>
          </svg>
        )}
      </Button>
      <div className="bg-border h-6 w-px" />
      <Button
        variant="secondary"
        onClick={handleCopyCallId}
        className="text-muted-foreground bg-sidebar-accent border-border whitespace-pre rounded-lg border px-2 py-1"
      >
        {copyingCallId ? "Copied" : callId}
      </Button>
    </div>
  );
});

export default MediaControls;
