"use client";

import React from "react";
import { useCallSelector, useWebRTCSelector } from "@/contexts/call-context";
import { useSession } from "@/components/providers/session";
import { Icons } from "@surf/ui/components/icons";
import { cn } from "@surf/ui/lib/utils";
import { type JSX, memo, useCallback, useMemo, useState, useRef, useEffect } from "react";
import { AnimatePresence, m } from "motion/react";
import { FiMaximize2, FiMinimize2, FiMonitor } from "react-icons/fi";
import { ParticipantAudioControl } from "@/components/call/participant-audio-control";
import { useMediaSettings } from "@/hooks/use-media-settings";

// Shared video tile styles - optimized for performance
const tileStyles = {
  base: "video-container relative overflow-hidden rounded-xl border border-border/30 bg-card shadow-sm",
  video: "size-full object-cover will-change-auto",
  placeholder: "flex size-full items-center justify-center bg-muted/30 dark:bg-muted/20",
  label: "absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg bg-background/90 px-2 py-1 border border-border/30",
  labelText: "text-xs font-medium text-foreground",
};

const LocalVideo = memo(function LocalVideo({
  stream,
  isScreenShare,
  peerId,
  keyId,
  isCameraOn,
  userImage,
}: {
  stream: MediaStream;
  isScreenShare?: boolean;
  peerId: string;
  keyId: string;
  isCameraOn: boolean;
  userImage?: string | null;
}) {
  const hasVideoTracks = stream?.getVideoTracks().some((track) => track.enabled);

  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && stream) {
        el.srcObject = stream;
      }
    },
    [stream]
  );

  return (
    <div
      className={cn(
        tileStyles.base,
        "aspect-video",
        isScreenShare
          ? "max-h-[140px] sm:max-h-[180px] min-h-[100px] sm:min-h-[140px]"
          : "max-h-[300px] sm:max-h-[500px] min-h-[150px] sm:min-h-[240px]"
      )}
    >
      {isCameraOn && hasVideoTracks ? (
        <video
          autoPlay
          playsInline
          muted
          className={tileStyles.video}
          ref={videoRef}
        />
      ) : (
        <div className={tileStyles.placeholder}>
          {userImage ? (
            <img
              src={userImage}
              alt="Your profile picture"
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-2 border-border object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full border-2 border-border bg-accent">
              <Icons.users className="h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground" />
            </div>
          )}
        </div>
      )}
      <div className={tileStyles.label}>
        <span className={tileStyles.labelText}>You</span>
      </div>
    </div>
  );
});

const RemoteVideoTile = memo(function RemoteVideoTile({
  stream,
  peerId,
  peerDisplayName,
  muted,
  keyId,
  isScreenShare,
  userImage,
  audioControl,
  onVolumeChange,
  onMutedChange,
}: {
  stream: MediaStream;
  peerId: string;
  peerDisplayName?: string;
  muted?: boolean;
  keyId: string;
  isScreenShare?: boolean;
  userImage?: string;
  audioControl?: { volume: number; muted: boolean };
  onVolumeChange?: (oderId: string, volume: number) => void;
  onMutedChange?: (oderId: string, muted: boolean) => void;
}) {
  const hasVideoTracks = stream?.getVideoTracks().some((track) => track.enabled);

  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && stream) {
        el.srcObject = stream;
        el.onloadedmetadata = () => {
          el.play().catch((e) =>
            console.warn(`Error playing remote video for ${peerDisplayName}:`, e)
          );
        };
      }
    },
    [stream, peerDisplayName]
  );

  return (
    <div
      className={cn(
        tileStyles.base,
        "aspect-video group",
        isScreenShare
          ? "max-h-[140px] sm:max-h-[180px] min-h-[100px] sm:min-h-[140px]"
          : "max-h-[300px] sm:max-h-[500px] min-h-[150px] sm:min-h-[240px]"
      )}
    >
      {hasVideoTracks && !muted ? (
        <video
          autoPlay
          playsInline
          className={tileStyles.video}
          ref={videoRef}
        />
      ) : (
        <div className={tileStyles.placeholder}>
          {userImage ? (
            <img
              src={userImage}
              alt={`${peerDisplayName || "User"}'s profile picture`}
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-full border-2 border-border object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full border-2 border-border bg-accent">
              <Icons.users className="h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground" />
            </div>
          )}
        </div>
      )}
      <div className={tileStyles.label}>
        <span className={tileStyles.labelText}>{peerDisplayName || "User"}</span>
        {muted && <Icons.micOffIcon className="size-3 text-destructive" />}
        {/* Volume control for remote participants */}
        {audioControl && onVolumeChange && onMutedChange && (
          <ParticipantAudioControl
            oderId={peerId}
            displayName={peerDisplayName}
            audioControl={{ oderId: peerId, ...audioControl }}
            onVolumeChange={onVolumeChange}
            onMutedChange={onMutedChange}
            variant="icon"
            className="opacity-0 group-hover:opacity-100"
          />
        )}
      </div>
    </div>
  );
});

const ScreenShareTile = memo(function ScreenShareTile({
  stream,
  label,
  keyId,
  isLocal = false,
}: {
  stream: MediaStream;
  label: string;
  keyId: string;
  isLocal?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el) {
        el.srcObject = stream;
        el.onloadedmetadata = () => {
          el.play().catch((e) =>
            console.warn(`Error playing screen share for ${label}:`, e)
          );
        };
      }
    },
    [stream, label]
  );

  return (
    <div
      className={cn(
        "relative rounded-xl border border-border/30 bg-card overflow-hidden shadow-lg",
        isExpanded ? "fixed inset-4 z-50" : "size-full"
      )}
    >
      <video
        autoPlay
        playsInline
        className="size-full object-contain bg-muted/20"
        ref={videoRef}
      />
      <div className="absolute top-2 left-2 flex items-center gap-2 rounded-lg bg-background/80 px-2 py-1 border border-border/30">
        <FiMonitor className="size-3.5 text-primary-blue" />
        <span className="text-xs font-medium text-foreground">{label}</span>
        {isLocal && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary-blue/10 text-primary-blue font-medium">
            You
          </span>
        )}
      </div>
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="absolute top-2 right-2 p-1.5 rounded-lg bg-background/80 border border-border/30 hover:bg-accent"
        aria-label={isExpanded ? "Minimize" : "Maximize"}
      >
        {isExpanded ? (
          <FiMinimize2 className="size-4 text-foreground" />
        ) : (
          <FiMaximize2 className="size-4 text-foreground" />
        )}
      </button>
    </div>
  );
});

// Calculate grid layout based on participant count - stable layout to prevent jumping
function getGridConfig(count: number) {
  if (count <= 1) return { cols: 1, rows: 1, className: "max-w-3xl" };
  if (count === 2) return { cols: 2, rows: 1, className: "max-w-5xl" };
  if (count <= 4) return { cols: 2, rows: 2, className: "max-w-5xl" };
  if (count <= 6) return { cols: 3, rows: 2, className: "max-w-6xl" };
  if (count <= 9) return { cols: 3, rows: 3, className: "max-w-6xl" };
  if (count <= 12) return { cols: 4, rows: 3, className: "max-w-7xl" };
  return { cols: 4, rows: 4, className: "max-w-7xl" };
}

// Recording indicator component
const RecordingIndicator = memo(function RecordingIndicator({ startedAt }: { startedAt: Date | null }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!startedAt) return;

    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.getTime()) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [startedAt]);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <m.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-destructive px-4 py-2 shadow-lg"
    >
      <span className="relative flex h-3 w-3">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
        <span className="relative inline-flex rounded-full h-3 w-3 bg-white" />
      </span>
      <span className="text-sm font-medium text-white">REC</span>
      <span className="text-sm font-mono text-white/80">{formatTime(elapsed)}</span>
    </m.div>
  );
});

const CallVideoGridComponent = memo(() => {
  const screenStream = useCallSelector((s) => s.screenStream);
  const remoteAudios = useCallSelector((s) => s.remoteAudios);
  const isCameraOn = useCallSelector((s) => s.isLocalCameraOn);
  const isScreenSharing = useCallSelector((s) => s.isScreenSharing);
  const isRecording = useCallSelector((s) => s.isRecording);
  const recordingStartedAt = useCallSelector((s) => s.recordingStartedAt);

  const localStream = useWebRTCSelector((w) => w.localStream);
  const remoteStreamsMap = useWebRTCSelector((w) => w.remoteStreams);

  // Audio control settings
  const { getUserAudioControl, setUserVolume, setUserMuted } = useMediaSettings();

  // Store audio element refs for applying volume
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  // Convert Map<string, MediaStream> to the format expected by the component
  // Use remoteAudios for display names since they're populated from participant info
  const remoteStreams = useMemo(() => {
    return Array.from(remoteStreamsMap.entries()).map(([userId, stream]) => {
      // Find matching audio info for display name
      const audioInfo = remoteAudios.find((audio) => audio.peerId === userId || audio.id === userId);
      return {
        stream,
        peerId: userId,
        displayName: audioInfo?.displayName || `User-${userId.slice(0, 6)}`,
        producerId: userId,
        kind: "video" as "video" | "audio",
        source: "webcam" as "webcam" | "screen",
        muted: false,
        userImage: undefined,
      };
    });
  }, [remoteStreamsMap, remoteAudios]);

  const session = useSession();
  const userImage = session?.user?.image || "/avatars/default.jpg";

  // Collect all streams
  const allStreams = useMemo(() => {
    const streams: {
      id: string;
      stream: MediaStream;
      type: "webcam" | "screen";
      peerId: string;
      displayName?: string;
      userImage?: string;
      muted?: boolean;
      isLocal?: boolean;
    }[] = [];

    if (localStream) {
      streams.push({
        id: "local-video",
        stream: localStream,
        type: "webcam",
        peerId: "local",
        displayName: "You",
        userImage: userImage,
        isLocal: true,
        muted: !isCameraOn,
      });
    }

    // Add local screen share
    if (
      screenStream &&
      screenStream.getVideoTracks().some((track) => track.readyState === "live" && track.enabled)
    ) {
      streams.push({
        id: "local-screen",
        stream: screenStream,
        type: "screen",
        peerId: "local",
        displayName: "Your screen",
        isLocal: true,
      });
    }

    remoteStreams.forEach(
      ({ stream, peerId, displayName, producerId, kind, source, muted, userImage: remoteUserImage }) => {
        if (!stream) return;
        if (kind !== "video") return;

        streams.push({
          id: producerId || peerId,
          stream,
          type: source === "screen" ? "screen" : "webcam",
          peerId,
          displayName,
          userImage: remoteUserImage,
          muted,
        });
      }
    );

    return streams;
  }, [localStream, screenStream, remoteStreams, isCameraOn, userImage]);

  const webcamStreams = useMemo(() => allStreams.filter((s) => s.type === "webcam"), [allStreams]);
  const screenStreams = useMemo(() => allStreams.filter((s) => s.type === "screen"), [allStreams]);

  const gridConfig = useMemo(() => getGridConfig(webcamStreams.length), [webcamStreams.length]);

  // Simple 1-2 participant layout without screen share
  if (webcamStreams.length <= 2 && screenStreams.length === 0) {
    return <OneOrTwo streams={webcamStreams} />;
  }

  // Complex layout with screen share or many participants
  return (
    <>
      {/* Recording Indicator */}
      <AnimatePresence>
        {isRecording && <RecordingIndicator startedAt={recordingStartedAt} />}
      </AnimatePresence>

      <div
        className="relative mb-16 sm:mb-20 flex h-[calc(100vh-80px)] sm:h-[calc(100vh-100px)] w-full flex-col bg-background p-3 sm:p-4 gap-3 sm:gap-4"
      >
        {/* Screen Share Section */}
        {screenStreams.length > 0 && (
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <div className="w-full h-full max-w-6xl">
              {screenStreams.map((screen) => (
                <ScreenShareTile
                  key={screen.id}
                  keyId={screen.id}
                  stream={screen.stream}
                  label={screen.isLocal ? "Your screen" : `${screen.displayName || "User"}'s screen`}
                  isLocal={screen.isLocal}
                />
              ))}
            </div>
          </div>
        )}

        {/* Webcam Grid Section */}
        <div
          className={cn(
            "flex items-center justify-center w-full",
            screenStreams.length > 0 ? "h-auto flex-shrink-0" : "flex-1"
          )}
        >
          {screenStreams.length > 0 ? (
            // Horizontal strip when screen sharing
            <div className="flex gap-2 sm:gap-3 overflow-x-auto py-2 px-1 justify-center max-w-full">
              {webcamStreams.map((participant) => (
                <div
                  key={participant.id}
                  className="flex-shrink-0"
                  style={{ width: "clamp(140px, 18vw, 180px)" }}
                >
                  {participant.isLocal ? (
                    <LocalVideo
                      keyId={participant.id}
                      peerId={participant.peerId}
                      stream={participant.stream}
                      isScreenShare={true}
                      isCameraOn={isCameraOn}
                      userImage={participant.userImage}
                    />
                  ) : (
                    <RemoteVideoTile
                      keyId={participant.id}
                      stream={participant.stream}
                      peerId={participant.peerId}
                      isScreenShare={true}
                      peerDisplayName={participant.displayName}
                      userImage={participant.userImage}
                      muted={participant.muted}
                      audioControl={getUserAudioControl(participant.peerId)}
                      onVolumeChange={setUserVolume}
                      onMutedChange={setUserMuted}
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            // Grid layout when no screen sharing
            <div
              className={cn("grid gap-3 sm:gap-4 w-full h-full mx-auto", gridConfig.className)}
              style={{
                gridTemplateColumns: `repeat(${gridConfig.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${gridConfig.rows}, minmax(0, 1fr))`,
              }}
            >
              {webcamStreams.map((participant) => (
                <div
                  key={participant.id}
                  className={cn(tileStyles.base, "aspect-video w-full h-full group")}
                >
                  <ParticipantTile
                    stream={participant.stream}
                    peerId={participant.peerId}
                    displayName={participant.displayName}
                    userImage={participant.userImage}
                    muted={participant.muted}
                    isLocal={participant.isLocal}
                    isCameraOn={participant.isLocal ? isCameraOn : !participant.muted}
                    audioControl={!participant.isLocal ? getUserAudioControl(participant.peerId) : undefined}
                    onVolumeChange={!participant.isLocal ? setUserVolume : undefined}
                    onMutedChange={!participant.isLocal ? setUserMuted : undefined}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audio elements for remote participants */}
        {remoteAudios.map(({ stream, id, peerId, displayName }) => {
          const participantId = peerId || id;
          const audioControl = getUserAudioControl(participantId);
          return (
            <audio
              key={id}
              autoPlay
              playsInline
              ref={(el) => {
                if (el) {
                  el.srcObject = stream;
                  // Apply volume control (clamp to [0, 1] range for HTML audio element)
                  // Volume slider goes 0-200 for boost, but audio element only accepts 0-1
                  const normalizedVolume = Math.min(1, Math.max(0, audioControl.volume / 100));
                  el.volume = audioControl.muted ? 0 : normalizedVolume;
                  el.muted = audioControl.muted;
                  audioElementsRef.current.set(participantId, el);
                  el.onloadedmetadata = () => {
                    el.play().catch((e) =>
                      console.warn(`Error playing audio for ${displayName || participantId}:`, e)
                    );
                  };
                }
              }}
            />
          );
        })}
      </div>
    </>
  );
});

// Unified participant tile component for grid layout
const ParticipantTile = memo(function ParticipantTile({
  stream,
  peerId,
  displayName,
  userImage,
  muted,
  isLocal,
  isCameraOn,
  audioControl,
  onVolumeChange,
  onMutedChange,
}: {
  stream: MediaStream;
  peerId: string;
  displayName?: string;
  userImage?: string;
  muted?: boolean;
  isLocal?: boolean;
  isCameraOn: boolean;
  audioControl?: { volume: number; muted: boolean };
  onVolumeChange?: (oderId: string, volume: number) => void;
  onMutedChange?: (oderId: string, muted: boolean) => void;
}) {
  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && stream) {
        // Only set srcObject if it's different to prevent unnecessary reloads
        if (el.srcObject !== stream) {
          el.srcObject = stream;
          el.onloadedmetadata = () => {
            el.play().catch((e) =>
              console.warn(`Error playing video for ${peerId}:`, e)
            );
          };
        }
      }
    },
    [stream, peerId]
  );

  const hasVideoTracks = useMemo(
    () => stream?.getVideoTracks().some((track) => track.enabled && track.readyState === "live"),
    [stream]
  );

  return (
    <>
      {isCameraOn && hasVideoTracks ? (
        <video
          autoPlay
          playsInline
          muted={isLocal}
          className={tileStyles.video}
          ref={videoRef}
        />
      ) : (
        <div className={tileStyles.placeholder}>
          {userImage ? (
            <img
              src={userImage}
              alt={`${displayName || "User"}'s profile picture`}
              className="h-12 w-12 sm:h-16 sm:w-16 rounded-full border-2 border-border object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-border bg-accent">
              <Icons.users className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground" />
            </div>
          )}
        </div>
      )}
      <div className={tileStyles.label}>
        <span className={tileStyles.labelText}>{displayName || "User"}</span>
        {muted && !isLocal && <Icons.micOffIcon className="size-3 text-destructive" />}
        {/* Volume control for remote participants */}
        {!isLocal && audioControl && onVolumeChange && onMutedChange && (
          <ParticipantAudioControl
            oderId={peerId}
            displayName={displayName}
            audioControl={{ oderId: peerId, ...audioControl }}
            onVolumeChange={onVolumeChange}
            onMutedChange={onMutedChange}
            variant="icon"
            className="opacity-0 group-hover:opacity-100 transition-opacity"
          />
        )}
      </div>
    </>
  );
});

CallVideoGridComponent.displayName = "CallVideoGridComponent";

export const CallVideoGrid = React.memo(CallVideoGridComponent);

interface OneOrTwoProps {
  streams: {
    id: string;
    stream: MediaStream;
    type: "webcam" | "screen";
    peerId: string;
    displayName?: string;
    userImage?: string;
    muted?: boolean;
    isLocal?: boolean;
  }[];
}

const OneOrTwo = memo(({ streams }: OneOrTwoProps) => {
  const remoteAudios = useCallSelector((s) => s.remoteAudios);
  const isCameraOn = useCallSelector((s) => s.isLocalCameraOn);
  const isRecording = useCallSelector((s) => s.isRecording);
  const recordingStartedAt = useCallSelector((s) => s.recordingStartedAt);

  // Audio control settings
  const { getUserAudioControl, setUserVolume, setUserMuted } = useMediaSettings();

  const videoRef = useCallback(
    (el: HTMLVideoElement | null, stream: MediaStream, displayName?: string) => {
      if (el) {
        el.srcObject = stream;
        el.onloadedmetadata = () => {
          el.play().catch((e) =>
            console.warn(`Error playing video for ${displayName || "User"}:`, e)
          );
        };
      }
    },
    []
  );

  const audioRef = useCallback(
    (el: HTMLAudioElement | null, stream: MediaStream, displayName: string | undefined, peerId: string) => {
      if (el) {
        el.srcObject = stream;
        // Apply volume control (clamp to [0, 1] range for HTML audio element)
        // Volume slider goes 0-200 for boost, but audio element only accepts 0-1
        const audioControl = getUserAudioControl(peerId);
        const normalizedVolume = Math.min(1, Math.max(0, audioControl.volume / 100));
        el.volume = audioControl.muted ? 0 : normalizedVolume;
        el.muted = audioControl.muted;
        el.onloadedmetadata = () => {
          el.play().catch((e) =>
            console.warn(`Error playing audio for ${displayName || peerId}:`, e)
          );
        };
      }
    },
    [getUserAudioControl]
  );

  return (
    <>
      {/* Recording Indicator */}
      <AnimatePresence>
        {isRecording && <RecordingIndicator startedAt={recordingStartedAt} />}
      </AnimatePresence>

      <div
        className="relative mb-16 sm:mb-20 flex h-[calc(100vh-80px)] sm:h-[calc(100vh-100px)] flex-1 flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 p-3 sm:p-4 bg-background"
      >
        {streams.map(({ id, stream, type, peerId, displayName, userImage: streamUserImage, muted, isLocal }) => {
          const isLocalUser = isLocal || displayName === "You";

          return (
            <div
              key={id}
              className={cn(
                tileStyles.base,
                "size-full max-w-3xl group"
              )}
            >
              {(isLocalUser && !isCameraOn) || (!isLocalUser && muted) ? (
                <div className={tileStyles.placeholder}>
                  {streamUserImage ? (
                    <img
                      src={streamUserImage}
                      alt={`${displayName || "User"}'s profile picture`}
                      className="h-20 w-20 sm:h-24 sm:w-24 rounded-full border-2 border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full border-2 border-border bg-accent">
                      <Icons.users className="h-10 w-10 sm:h-12 sm:w-12 text-muted-foreground" />
                    </div>
                  )}
                </div>
              ) : (
                <video
                  autoPlay
                  playsInline
                  muted={isLocalUser}
                  className={tileStyles.video}
                  ref={(el) => videoRef(el, stream, displayName || "User")}
                />
              )}
              <div className={tileStyles.label}>
                <span className={tileStyles.labelText}>{displayName}</span>
                {muted && !isLocalUser && <Icons.micOffIcon className="size-3 text-destructive" />}
                {/* Volume control for remote participants */}
                {!isLocalUser && (
                  <ParticipantAudioControl
                    oderId={peerId}
                    displayName={displayName}
                    audioControl={getUserAudioControl(peerId)}
                    onVolumeChange={setUserVolume}
                    onMutedChange={setUserMuted}
                    variant="icon"
                    className="opacity-0 group-hover:opacity-100"
                  />
                )}
              </div>
            </div>
          );
        })}
        {remoteAudios.map(({ stream, id, peerId, displayName }) => (
          <audio
            key={id}
            autoPlay
            playsInline
            ref={(el) => audioRef(el, stream, displayName || "User", peerId || "User")}
          />
        ))}
      </div>
    </>
  );
});

OneOrTwo.displayName = "OneOrTwo";
