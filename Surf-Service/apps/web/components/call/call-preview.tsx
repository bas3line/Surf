"use client";

import { useCallContext } from "@/contexts/call-context";
import { useCallAccess } from "@/hooks/use-call-access";
import { useCallDevices } from "@/hooks/use-call-devices";
import { useCallJoin } from "@/hooks/use-call-join";
import { useSession } from "@/components/providers/session";
import { PeopleInMeeting, type Participant } from "@/components/ui/audio-chat";
import { Button } from "@surf/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@surf/ui/components/dropdown-menu";
import { Icons } from "@surf/ui/components/icons";
import { LoadingButton } from "@surf/ui/components/loading-button";
import { cn } from "@surf/ui/lib/utils";
import { ArrowRight, ChevronDown, Loader2, Lock } from "lucide-react";
import { useEffect, useRef, useState, useCallback } from "react";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1284";

export const CallPreview = () => {
  const { state, dispatch, webrtc } = useCallContext();
  const session = useSession();
  const {
    videoDevices,
    audioDevices,
    selectedVideo,
    selectedAudio,
    handleDeviceChange,
  } = useCallDevices();
  const { isCreator, hasAccess, isAccessLoading, isRequestingAccess, isLocked, handleRequestAccess } =
    useCallAccess();
  const { handleJoin } = useCallJoin();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [meetingParticipants, setMeetingParticipants] = useState<Participant[]>([]);

  const fetchMeetingParticipants = useCallback(async () => {
    if (!state.callId) return;

    try {
      const response = await fetch(`${API_BASE}/api/calls/${state.callId}/participants`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        const participants: Participant[] = (data.participants || []).map((p: any) => ({
          id: p.id,
          name: p.name || p.email?.split("@")[0] || "User",
          avatar: p.image || "/avatars/default.jpg",
          isSpeaking: false,
        }));
        setMeetingParticipants(participants);
      }
    } catch (error) {
      console.error("Error fetching meeting participants:", error);
    }
  }, [state.callId]);

  useEffect(() => {
    fetchMeetingParticipants();
    // Poll for participants every 10 seconds while in preview
    const interval = setInterval(fetchMeetingParticipants, 10000);
    return () => clearInterval(interval);
  }, [fetchMeetingParticipants]);

  const handleTogglePreviewCamera = () => {
    const stream = state.previewStream;
    if (!stream) {
      dispatch({
        type: "SET_LOCAL_CAMERA_ON",
        payload: !state.isLocalCameraOn,
      });
      return;
    }
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      const next = !videoTrack.enabled;
      videoTrack.enabled = next;
      dispatch({ type: "SET_LOCAL_CAMERA_ON", payload: next });
    }
  };

  const handleTogglePreviewMic = () => {
    const stream = state.previewStream;
    if (!stream) {
      dispatch({ type: "SET_LOCAL_MIC_ON", payload: !state.isLocalMicOn });
      return;
    }
    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      const next = !audioTrack.enabled;
      audioTrack.enabled = next;
      dispatch({ type: "SET_LOCAL_MIC_ON", payload: next });
    }
  };

  useEffect(() => {
    let active = true;
    let currentStream: MediaStream | null = null;

    const getStream = async () => {
      if (state.joined) return;

      try {
        const constraints: MediaStreamConstraints = {
          video: selectedVideo ? { deviceId: { exact: selectedVideo } } : true,
          audio: selectedAudio ? { deviceId: { exact: selectedAudio } } : true,
        };
        const s = await navigator.mediaDevices.getUserMedia(constraints);
        if (active) {
          currentStream = s;
          const v = s.getVideoTracks()[0];
          if (v) v.enabled = state.isLocalCameraOn;
          const a = s.getAudioTracks()[0];
          if (a) a.enabled = state.isLocalMicOn;
          dispatch({ type: "SET_PREVIEW_STREAM", payload: s });
        } else {
          // Component unmounted before stream was set, stop all tracks
          s.getTracks().forEach((track) => track.stop());
        }
      } catch (err) {
        console.error("Error getting preview stream:", err);
        if (active) {
          dispatch({ type: "SET_PREVIEW_STREAM", payload: null });
        }
      }
    };
    getStream();
    return () => {
      active = false;
      // Stop all tracks when switching devices or unmounting
      if (currentStream) {
        currentStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [
    selectedVideo,
    selectedAudio,
    state.joined,
    state.isLocalCameraOn,
    state.isLocalMicOn,
    dispatch,
  ]);

  useEffect(() => {
    if (videoRef.current && state.previewStream) {
      videoRef.current.srcObject = state.previewStream;
    }
  }, [state.previewStream]);

  useEffect(() => {
    if (!state.previewStream) return;
    const enumerate = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        dispatch({
          type: "SET_VIDEO_DEVICES",
          payload: devices.filter((d) => d.kind === "videoinput"),
        });
        dispatch({
          type: "SET_AUDIO_DEVICES",
          payload: devices.filter((d) => d.kind === "audioinput"),
        });
      } catch (error) {
        console.error("Failed to enumerate devices", error);
      }
    };
    enumerate();
  }, [state.previewStream, dispatch]);

  return (
    <div className="flex size-full items-center justify-center relative bg-background">
      {/* People in Meeting - shown when there are participants */}
      {meetingParticipants.length > 0 && (
        <div className="fixed bottom-6 left-6 z-50">
          <PeopleInMeeting
            participants={meetingParticipants}
            onJoin={handleJoin}
          />
        </div>
      )}

      <div className="flex w-full max-w-3xl flex-col gap-4 p-4">
        <div className="bg-card dark:bg-card/80 aspect-video w-full overflow-hidden rounded-xl border border-border/50 shadow-sm">
          {state.isLocalCameraOn && state.previewStream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="size-full object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-muted dark:bg-muted/50">
              {session?.user?.image ? (
                <img
                  src={session.user.image!}
                  alt="Your profile picture"
                  className="h-32 w-32 rounded-full border-4 border-border object-cover"
                />
              ) : (
                <div className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-border bg-accent">
                  <Icons.users className="h-16 w-16 text-muted-foreground" />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="item-center flex justify-center gap-2.5">
          <CallPreviewButton>
            <Button
              onClick={handleTogglePreviewCamera}
              className={cn(
                "hover:bg-muted/90 flex size-7 items-center justify-center rounded-xl bg-transparent transition-all duration-300",
                !state.isLocalCameraOn &&
                  "bg-primary-red/10 hover:bg-primary-red/10 hover:text-primary-red"
              )}
              aria-label={
                state.isLocalCameraOn ? "Turn camera off" : "Turn camera on"
              }
            >
              {state.isLocalCameraOn ? (
                <Icons.videoIcon className="text-primary-blue size-5" />
              ) : (
                <Icons.videoOffIcon
                  className="size-5"
                  fill="fill-primary-red stroke-primary-red"
                />
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2.5 outline-none">
                <span className="text-lg font-medium">Camera</span>
                <ChevronDown className="fill-primary-icon size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="center"
                className="bg-inset-accent mt-2 space-y-1 rounded-xl shadow-none"
              >
                {videoDevices.map((device) => (
                  <DropdownMenuItem
                    key={device.deviceId}
                    onClick={() => handleDeviceChange("video", device.deviceId)}
                    className={cn(
                      "hover:bg-muted/50! cursor-pointer rounded-lg transition-all duration-300",
                      selectedVideo === device.deviceId && "bg-muted/50"
                    )}
                  >
                    {device.label ||
                      `Camera (${device.deviceId.slice(0, 8)}...)`}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CallPreviewButton>
          <CallPreviewButton>
            <Button
              onClick={handleTogglePreviewMic}
              className={cn(
                "hover:bg-muted/90 flex size-7 items-center justify-center rounded-xl bg-transparent p-1 transition-all duration-300",
                !state.isLocalMicOn && "bg-primary-red/10"
              )}
              aria-label={
                state.isLocalMicOn ? "Mute microphone" : "Unmute microphone"
              }
            >
              {state.isLocalMicOn ? (
                <Icons.micIcon className="text-primary-blue size-5" />
              ) : (
                <Icons.micOffIcon className="size-5" fill="fill-primary-red" />
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2.5 outline-none">
                <span className="text-lg font-medium">Microphone</span>
                <ChevronDown className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="center"
                className="bg-inset-accent mt-2 space-y-1 rounded-xl shadow-none"
              >
                {audioDevices.map((device) => (
                  <DropdownMenuItem
                    key={device.deviceId}
                    onClick={() => {
                      handleDeviceChange("audio", device.deviceId);
                    }}
                    className={cn(
                      "hover:bg-muted/50! cursor-pointer rounded-lg transition-all duration-300",
                      selectedAudio === device.deviceId && "bg-muted/50"
                    )}
                  >
                    {device.label ||
                      `Microphone (${device.deviceId.slice(0, 8)}...)`}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CallPreviewButton>

          {/* AI Transcription Toggle - Only visible to meeting creator */}
          {isCreator && (
            <button
              onClick={() =>
                dispatch({
                  type: "SET_AI_TRANSCRIPTION_ENABLED",
                  payload: !state.aiTranscription.enabled,
                })
              }
              className={cn(
                "bg-card dark:bg-card/80 border-border/50 flex items-center justify-center gap-2 rounded-3xl border px-3.5 py-2.5 shadow-sm transition-all duration-300 hover:bg-accent/50",
                state.aiTranscription.enabled &&
                  "border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20"
              )}
              aria-label={
                state.aiTranscription.enabled
                  ? "Disable AI transcription"
                  : "Enable AI transcription"
              }
            >
              <div
                className={cn(
                  "flex size-7 items-center justify-center rounded-xl transition-all duration-300",
                  state.aiTranscription.enabled
                    ? "bg-purple-500/20"
                    : "bg-transparent"
                )}
              >
                <Icons.aiNotesIcon
                  className={cn(
                    "size-5",
                    state.aiTranscription.enabled
                      ? "text-purple-500"
                      : "text-muted-foreground"
                  )}
                />
              </div>
              <span
                className={cn(
                  "text-lg font-medium",
                  state.aiTranscription.enabled && "text-purple-500"
                )}
              >
                AI Notes
              </span>
            </button>
          )}

          {isAccessLoading ? (
            <div className="bg-card dark:bg-card/80 border-border/50 flex items-center justify-center gap-2.5 rounded-3xl border px-4 py-2.5 shadow-sm">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-lg font-medium text-muted-foreground">Loading...</span>
            </div>
          ) : isLocked && !hasAccess && !isCreator ? (
            <div className="flex items-center gap-2 rounded-3xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-amber-600">
              <Lock className="size-5" />
              <span className="text-lg font-medium">Meeting Locked</span>
            </div>
          ) : isCreator || hasAccess ? (
            <LoadingButton
              onClick={handleJoin}
              aria-label="Join call"
              className="bg-primary-blue hover:bg-primary-blue/90 border-primary-blue flex items-center justify-center gap-2.5 rounded-3xl border px-3.5 py-2.5 text-lg text-white transition-all duration-300"
            >
              <span className="text-lg font-medium">Enter Call</span>
              <div className="flex size-7 items-center justify-center rounded-xl bg-white p-1">
                <ArrowRight className="text-primary-blue size-4" />
              </div>
            </LoadingButton>
          ) : (
            <LoadingButton
              onClick={handleRequestAccess}
              disabled={isRequestingAccess}
              loading={isRequestingAccess}
              aria-label="Request access to join call"
              className="bg-primary-blue hover:bg-primary-blue/90 border-primary-blue flex items-center justify-center gap-2.5 rounded-3xl border px-3.5 py-2.5 text-lg text-white transition-all duration-300"
            >
              <span className="text-lg font-medium">
                {isRequestingAccess ? "Sending Request..." : "Request Access"}
              </span>
              <div className="flex size-7 items-center justify-center rounded-xl bg-white p-1">
                <ArrowRight className="text-primary-blue size-4" />
              </div>
            </LoadingButton>
          )}
        </div>
      </div>
    </div>
  );
};

const CallPreviewButton = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  return (
    <div
      className={cn(
        "bg-card dark:bg-card/80 border-border/50 flex items-center justify-center gap-2 rounded-3xl border px-3.5 py-2.5 shadow-sm hover:bg-accent/50 transition-colors",
        className
      )}
    >
      {children}
    </div>
  );
};
