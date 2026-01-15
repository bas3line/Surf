"use client";

import { CallPreview } from "@/components/call/call-preview";
import { CallVideoGrid } from "@/components/call/call-video-grid";
import { MediaControls } from "@/components/call/media-controls";
import { ChatSidebar } from "@/components/rooms/chat-sidebar";
import { StackedJoinRequests } from "@/components/toasts/stacked-join-requests";
import { useCallContext } from "@/contexts/call-context";
import { useAITranscription } from "@/hooks/use-ai-transcription";
import { useCallDevices } from "@/hooks/use-call-devices";
import { useCallJoin } from "@/hooks/use-call-join";
import { useCallMediaControls } from "@/hooks/use-call-media-controls";
import { useCallProducers } from "@/hooks/use-call-producers";
import { useNotificationSound } from "@/hooks/use-notification-sound";
import { useMediaSettings } from "@/hooks/use-media-settings";
import type { ActiveSection } from "@/lib/types";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useRef, useCallback } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";

const isDev = process.env.NODE_ENV === "development";

interface JoinRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  timestamp?: Date;
}

interface ParticipantInfo {
  id: string;
  name: string;
  email?: string;
  image?: string;
}

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL;

export function CallRoom({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeSection, setActiveSection] = useState<ActiveSection | null>(
    null
  );
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [participantInfoMap, setParticipantInfoMap] = useState<Map<string, ParticipantInfo>>(new Map());
  const previousRequestIdsRef = useRef<Set<string>>(new Set());
  const fetchedParticipantsRef = useRef<Set<string>>(new Set());
  const { state, dispatch, webrtc, session } = useCallContext();
  const {
    toggleCamera,
    toggleMic,
    toggleRecording,
    handleToggleScreenShare,
    updateScreenShareQuality,
    handleHangup,
    handleEndCall,
    toggleLock,
    toggleAccessType,
    isScreenSharing,
    isMicOn,
    isRecording,
    isLocked,
    accessType,
  } = useCallMediaControls();

  const { videoDevices, audioDevices, handleDeviceChange } = useCallDevices();
  const { playNotificationSound } = useNotificationSound("request-joined");
  const { handleJoin } = useCallJoin();
  const mediaSettings = useMediaSettings();

  // Helper to get participant display name
  const getParticipantName = useCallback((participantId: string): string => {
    // Check local user first
    if (participantId === session?.user?.id) {
      return session?.user?.name || session?.user?.email || "You";
    }
    // Check creator info
    if (state.creatorInfo?.creatorId === participantId) {
      return state.creatorInfo.creatorName || state.creatorInfo.creatorEmail;
    }
    // Check participant info map
    const info = participantInfoMap.get(participantId);
    if (info) {
      return info.name || info.email || `User-${participantId.slice(0, 6)}`;
    }
    return `User-${participantId.slice(0, 6)}`;
  }, [state.creatorInfo, participantInfoMap, session?.user]);

  // AI Transcription hook
  const { stopAndGetTranscription } = useAITranscription({
    localStream: webrtc.localStream,
    localParticipantId: session?.user?.id || "",
    localDisplayName: session?.user?.name || session?.user?.email || "You",
    remoteStreams: webrtc.remoteStreams,
    getParticipantName,
  });

  useCallProducers();

  useEffect(() => {
    if (id) {
      dispatch({ type: "SET_CALL_ID", payload: id });
    }
  }, [id, dispatch]);

  // Fetch participant info from API
  const fetchParticipantInfo = useCallback(async () => {
    if (!id || !state.joined) return;

    try {
      const response = await fetch(`${API_BASE}/api/calls/${id}/participants`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        const newMap = new Map<string, ParticipantInfo>();

        (data.participants || []).forEach((p: any) => {
          newMap.set(p.id, {
            id: p.id,
            name: p.name || p.email?.split("@")[0] || "User",
            email: p.email,
            image: p.image,
          });
          fetchedParticipantsRef.current.add(p.id);
        });

        setParticipantInfoMap(newMap);
      }
    } catch (error) {
      if (isDev) console.error("Error fetching participant info:", error);
    }
  }, [id, state.joined]);

  // Fetch participant info when joining or when new participants are detected
  useEffect(() => {
    if (!state.joined || !id) return;

    // Check if there are any new participants we haven't fetched info for
    const hasNewParticipants = webrtc.participants.some(
      (participantId) => !fetchedParticipantsRef.current.has(participantId)
    );

    if (hasNewParticipants || participantInfoMap.size === 0) {
      fetchParticipantInfo();
    }
  }, [state.joined, id, webrtc.participants, fetchParticipantInfo, participantInfoMap.size]);

  // Helper to get participant image
  const getParticipantImage = useCallback((participantId: string): string | undefined => {
    const info = participantInfoMap.get(participantId);
    return info?.image;
  }, [participantInfoMap]);

  useEffect(() => {
    // Convert remote streams to audio format expected by state
    const audioStreams = Array.from(webrtc.remoteStreams.entries()).map(([userId, stream]) => ({
      id: userId,
      stream: stream,
      peerId: userId,
      displayName: getParticipantName(userId),
    }));

    dispatch({
      type: "SET_REMOTE_AUDIOS",
      payload: audioStreams,
    });
  }, [webrtc.remoteStreams, webrtc.participants, dispatch, getParticipantName]);

  // Fetch join requests for creator - only on mount, no polling
  useEffect(() => {
    if (!state.isCreator || !state.joined || !id) return;

    const fetchJoinRequests = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${id}/join-requests`,
          { credentials: "include" }
        );

        if (response.ok) {
          const data = await response.json();
          const newRequests: JoinRequest[] = (data.requests || []).map((req: any) => ({
            id: req.id,
            userId: req.userId,
            userName: req.userName,
            userEmail: req.userEmail,
            timestamp: req.timestamp ? new Date(req.timestamp) : undefined,
          }));

          // Check for new requests and play notification sound
          const newRequestIds = new Set(newRequests.map((r) => r.id));
          const hasNewRequests = newRequests.some(
            (r) => !previousRequestIdsRef.current.has(r.id)
          );

          if (hasNewRequests && previousRequestIdsRef.current.size > 0) {
            playNotificationSound();
          }

          previousRequestIdsRef.current = newRequestIds;
          setJoinRequests(newRequests);
        }
      } catch (error) {
        console.error("Error fetching join requests:", error);
      }
    };

    fetchJoinRequests();
    // Removed polling - join requests should be pushed via WebSocket in the future
  }, [id, state.isCreator, state.joined, playNotificationSound]);

  const removeJoinRequest = useCallback((userId: string) => {
    setJoinRequests((prev) => prev.filter((r) => r.userId !== userId));
  }, []);

  const participants = [
    ...(state.creatorInfo
      ? [
          {
            id: state.creatorInfo.creatorId,
            displayName:
              state.creatorInfo.creatorName || state.creatorInfo.creatorEmail,
            isCreator: true,
            isMicOn:
              state.creatorInfo.creatorId === session?.user?.id
                ? isMicOn
                : true, // Assume remote participants have mic on by default
            isCameraOn: (() => {
              const isLocalCreator =
                state.creatorInfo.creatorId === session?.user?.id;
              if (isLocalCreator) {
                return (
                  webrtc.localStream
                    ?.getVideoTracks()
                    .some((track) => track.enabled) ?? false
                );
              }
              // Check if remote stream has video
              const remoteStream = webrtc.remoteStreams.get(state.creatorInfo.creatorId);
              return remoteStream?.getVideoTracks().some(track => track.enabled) ?? false;
            })(),
          },
        ]
      : []),
    ...webrtc.participants
      .filter((participantId) => participantId !== state.creatorInfo?.creatorId)
      .map((participantId) => {
        const isLocalPeer = participantId === session?.user?.id;
        const remoteStream = webrtc.remoteStreams.get(participantId);
        const cameraEnabled = isLocalPeer
          ? (webrtc.localStream
              ?.getVideoTracks()
              .some((track) => track.enabled) ?? false)
          : remoteStream?.getVideoTracks().some(track => track.enabled) ?? false;

        return {
          id: participantId,
          displayName: getParticipantName(participantId),
          image: getParticipantImage(participantId),
          isCreator: false,
          isMicOn: isLocalPeer ? isMicOn : true,
          isCameraOn: cameraEnabled,
        };
      }),
  ];

  // AI Transcription toggle handler
  const handleToggleAITranscription = useCallback(() => {
    const { aiTranscription } = state;

    // If not enabled, enable it and start transcription
    if (!aiTranscription.enabled) {
      dispatch({ type: "SET_AI_TRANSCRIPTION_ENABLED", payload: true });
      dispatch({ type: "START_AI_TRANSCRIPTION" });
      alertToast.success("AI Notes enabled and transcription started");
      return;
    }

    // If enabled but not active, start it
    if (!aiTranscription.isActive) {
      dispatch({ type: "START_AI_TRANSCRIPTION" });
      alertToast.success("AI transcription started");
    } else if (aiTranscription.isPaused) {
      dispatch({ type: "RESUME_AI_TRANSCRIPTION" });
      alertToast.success("AI transcription resumed");
    } else {
      dispatch({ type: "PAUSE_AI_TRANSCRIPTION" });
      alertToast.info("AI transcription paused");
    }
  }, [state, dispatch]);

  // Handle AI transcription on hangup
  const handleHangupWithTranscription = useCallback(async () => {
    if (state.aiTranscription.enabled && state.aiTranscription.isActive) {
      dispatch({ type: "STOP_AI_TRANSCRIPTION" });
      alertToast.info("Processing AI transcription...");

      try {
        const result = await stopAndGetTranscription();
        if (result.success) {
          alertToast.success("Meeting transcription saved");
        } else if (result.error) {
          if (isDev) console.error("[AI Transcription] Error:", result.error);
        }
      } catch (error) {
        if (isDev) console.error("[AI Transcription] Failed to save:", error);
      }
    }

    handleHangup();
  }, [state.aiTranscription, dispatch, stopAndGetTranscription, handleHangup]);

  // Handle AI transcription on end call
  const handleEndCallWithTranscription = useCallback(async () => {
    if (state.aiTranscription.enabled && state.aiTranscription.isActive) {
      dispatch({ type: "STOP_AI_TRANSCRIPTION" });
      alertToast.info("Processing AI transcription...");

      try {
        const result = await stopAndGetTranscription();
        if (result.success) {
          alertToast.success("Meeting transcription saved");
        } else if (result.error) {
          if (isDev) console.error("[AI Transcription] Error:", result.error);
        }
      } catch (error) {
        if (isDev) console.error("[AI Transcription] Failed to save:", error);
      }
    }

    handleEndCall();
  }, [state.aiTranscription, dispatch, stopAndGetTranscription, handleEndCall]);

  // Auto-start AI transcription when joining if enabled
  useEffect(() => {
    if (state.joined && state.aiTranscription.enabled && !state.aiTranscription.isActive) {
      dispatch({ type: "START_AI_TRANSCRIPTION" });
    }
  }, [state.joined, state.aiTranscription.enabled, state.aiTranscription.isActive, dispatch]);

  const openSidebarWithSection = (section: ActiveSection | null) => {
    const paramsCopy = new URLSearchParams(searchParams.toString());
    const isSameSectionActive = state.isChatOpen && activeSection === section;

    if (isSameSectionActive) {
      paramsCopy.delete("section");
      router.push(`?${paramsCopy.toString()}`);
      setActiveSection(null);
      dispatch({ type: "SET_CHAT_OPEN", payload: false });
      return;
    }

    paramsCopy.set("section", section || "");
    router.push(`?${paramsCopy.toString()}`);
    setActiveSection(section);
    if (!state.isChatOpen) {
      dispatch({ type: "SET_CHAT_OPEN", payload: true });
    }
    if (section === "chat") {
      dispatch({ type: "RESET_UNREAD_CHAT" });
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center overflow-x-hidden bg-background">
      {!state.joined ? (
        <CallPreview />
      ) : (
        <>
          <CallVideoGrid />
          <MediaControls
            localStream={webrtc.localStream}
            joined={state.joined}
            activeSection={activeSection}
            onHangup={handleHangupWithTranscription}
            onEndCall={handleEndCallWithTranscription}
            isCreator={state.isCreator}
            isScreenSharing={isScreenSharing}
            onToggleScreenShare={handleToggleScreenShare}
            onUpdateScreenShareQuality={updateScreenShareQuality}
            onToggleCamera={toggleCamera}
            onToggleMic={toggleMic}
            isMicOn={isMicOn}
            onToggleRecording={toggleRecording}
            isRecording={isRecording}
            onToggleChat={() => openSidebarWithSection("chat")}
            onToggleParticipants={() => openSidebarWithSection("participants")}
            onDeviceChange={handleDeviceChange}
            videoDevices={videoDevices}
            audioDevices={audioDevices}
            selectedVideo={state.selectedVideo || ""}
            selectedAudio={state.selectedAudio || ""}
            socket={webrtc.webSocket}
            userId={session?.user?.id || ""}
            isLocked={isLocked}
            onToggleLock={toggleLock}
            accessType={accessType}
            onToggleAccessType={toggleAccessType}
            isAITranscriptionEnabled={state.aiTranscription.enabled}
            isAITranscriptionActive={state.aiTranscription.isActive}
            isAITranscriptionPaused={state.aiTranscription.isPaused}
            onToggleAITranscription={state.isCreator ? handleToggleAITranscription : undefined}
            screenStream={state.screenStream}
            mediaSettings={mediaSettings}
            peerConnection={webrtc.peerConnection}
          />

          <ChatSidebar
            open={state.isChatOpen}
            onOpenChange={(open) => {
              if (!open) {
                const paramsCopy = new URLSearchParams(searchParams.toString());
                paramsCopy.delete("section");
                router.push(`?${paramsCopy.toString()}`);
                setActiveSection(null);
              }
              dispatch({ type: "SET_CHAT_OPEN", payload: open });
              if (open) {
                dispatch({ type: "RESET_UNREAD_CHAT" });
              }
            }}
            socket={webrtc.webSocket}
            userId={session?.user?.id || ""}
            displayName={session?.user?.name || session?.user?.email || "User"}
            userAvatar={session?.user?.image || "/avatars/default.jpg"}
            participants={participants}
            activeSection={activeSection}
            onActiveSectionChange={openSidebarWithSection}
          />

          {/* Stacked join requests for creator */}
          {state.isCreator && (
            <StackedJoinRequests
              requests={joinRequests}
              callId={id}
              onApprove={removeJoinRequest}
              onReject={removeJoinRequest}
              onDismiss={removeJoinRequest}
            />
          )}
        </>
      )}
    </div>
  );
}
