"use client";

import { useCallback, useEffect, useRef } from "react";
import { useCallSelector } from "@/contexts/call-context";

const AI_SERVICE_URL = process.env.NEXT_PUBLIC_AI_SERVICE_URL || "http://localhost:3001";
const isDev = process.env.NODE_ENV === "development";

// Development-only logging for AI Transcription
const devLog = (...args: unknown[]) => {
  if (isDev) {
    console.log("[AI Transcription]", ...args);
  }
};

const devWarn = (...args: unknown[]) => {
  if (isDev) {
    console.warn("[AI Transcription]", ...args);
  }
};

const devError = (...args: unknown[]) => {
  // Always log errors, but with prefix only in dev
  if (isDev) {
    console.error("[AI Transcription]", ...args);
  } else {
    console.error(...args);
  }
};

// Per-participant audio recorder
interface ParticipantRecorder {
  participantId: string;
  displayName: string;
  mediaRecorder: MediaRecorder | null;
  audioChunks: Blob[];
  isActive: boolean;
  // Track recording segments for proper timestamp calculation
  segments: Array<{ startTime: number; endTime: number | null }>;
}

interface UseAITranscriptionOptions {
  localStream: MediaStream | null;
  localParticipantId: string;
  localDisplayName: string;
  remoteStreams: Map<string, MediaStream>;
  getParticipantName: (participantId: string) => string;
}

interface UseAITranscriptionReturn {
  isActive: boolean;
  isPaused: boolean;
  stopAndGetTranscription: () => Promise<{
    success: boolean;
    transcript?: unknown;
    error?: string;
  }>;
}

export function useAITranscription({
  localStream,
  localParticipantId,
  localDisplayName,
  remoteStreams,
  getParticipantName,
}: UseAITranscriptionOptions): UseAITranscriptionReturn {
  // Use selectors to get AI transcription state
  const callId = useCallSelector((state) => state.callId);
  const aiTranscriptionIsActive = useCallSelector((state) => state.aiTranscription.isActive);
  const aiTranscriptionIsPaused = useCallSelector((state) => state.aiTranscription.isPaused);
  const aiTranscriptionStartedAt = useCallSelector((state) => state.aiTranscription.startedAt);

  // Per-participant recorders
  const recordersRef = useRef<Map<string, ParticipantRecorder>>(new Map());
  const recordingStartTimeRef = useRef<number>(0);

  // Create recorder for a participant stream
  const createRecorder = useCallback(
    (participantId: string, displayName: string, stream: MediaStream): ParticipantRecorder => {
      const recorder: ParticipantRecorder = {
        participantId,
        displayName,
        mediaRecorder: null,
        audioChunks: [],
        isActive: false,
        segments: [],
      };

      devLog(`Creating recorder for ${displayName} (${participantId})`);
      devLog(`Stream has ${stream.getAudioTracks().length} audio tracks, ${stream.getVideoTracks().length} video tracks`);

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        devWarn(`No audio tracks for ${participantId}`);
        return recorder;
      }

      // Check if audio track is enabled
      const audioTrack = audioTracks[0]!;
      devLog(`Audio track for ${displayName}: enabled=${audioTrack.enabled}, muted=${audioTrack.muted}, readyState=${audioTrack.readyState}`);

      try {
        // Create audio-only stream
        const audioStream = new MediaStream(audioTracks);

        const mediaRecorder = new MediaRecorder(audioStream, {
          mimeType: "audio/webm;codecs=opus",
        });

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            recorder.audioChunks.push(event.data);
            devLog(`${displayName}: received ${event.data.size} bytes, total chunks: ${recorder.audioChunks.length}`);
          }
        };

        mediaRecorder.onerror = (error) => {
          devError(`Recorder error for ${participantId}:`, error);
        };

        mediaRecorder.onstart = () => {
          devLog(`MediaRecorder started for ${displayName}`);
        };

        mediaRecorder.onstop = () => {
          devLog(`MediaRecorder stopped for ${displayName}, chunks: ${recorder.audioChunks.length}`);
        };

        recorder.mediaRecorder = mediaRecorder;
        devLog(`MediaRecorder created successfully for ${displayName}`);
      } catch (error) {
        devError(`Failed to create recorder for ${participantId}:`, error);
      }

      return recorder;
    },
    []
  );

  // Start recording for a participant
  const startRecorder = useCallback((recorder: ParticipantRecorder) => {
    if (recorder.mediaRecorder && recorder.mediaRecorder.state === "inactive") {
      // Don't clear chunks - we want to keep all audio across pause/resume
      // Track the segment start time relative to recording start
      const segmentStartTime = Date.now() - recordingStartTimeRef.current;
      recorder.segments.push({ startTime: segmentStartTime, endTime: null });
      recorder.mediaRecorder.start(1000); // Collect data every second
      recorder.isActive = true;
      devLog(`Started recording for ${recorder.displayName} at segment offset ${segmentStartTime}ms`);
    }
  }, []);

  // Stop recording for a participant (pause or final stop)
  const stopRecorder = useCallback((recorder: ParticipantRecorder) => {
    if (recorder.mediaRecorder && recorder.mediaRecorder.state === "recording") {
      // Close out the current segment with end time
      const currentSegment = recorder.segments[recorder.segments.length - 1];
      if (currentSegment && currentSegment.endTime === null) {
        currentSegment.endTime = Date.now() - recordingStartTimeRef.current;
      }
      recorder.mediaRecorder.stop();
      recorder.isActive = false;
      devLog(`Stopped recording for ${recorder.displayName}, segments: ${recorder.segments.length}`);
    }
  }, []);

  // Cleanup a recorder
  const cleanupRecorder = useCallback((recorder: ParticipantRecorder) => {
    stopRecorder(recorder);
  }, [stopRecorder]);

  // Manage recorders based on AI transcription state
  useEffect(() => {
    if (!aiTranscriptionIsActive) {
      // Don't cleanup here - let stopAndGetTranscription handle final data collection
      // Only stop active recorders (they'll be cleaned up after data is collected)
      recordersRef.current.forEach((recorder) => {
        if (recorder.isActive) {
          stopRecorder(recorder);
        }
      });
      return;
    }

    // Set recording start time on first activation
    if (recordingStartTimeRef.current === 0) {
      recordingStartTimeRef.current = aiTranscriptionStartedAt || Date.now();
    }

    // Handle pause state
    if (aiTranscriptionIsPaused) {
      recordersRef.current.forEach((recorder) => {
        stopRecorder(recorder);
      });
      return;
    }

    // Active and not paused - start/resume recording

    // Add/update local stream recorder
    if (localStream) {
      if (!recordersRef.current.has(localParticipantId)) {
        const recorder = createRecorder(localParticipantId, localDisplayName, localStream);
        recordersRef.current.set(localParticipantId, recorder);
      }
      const localRecorder = recordersRef.current.get(localParticipantId);
      if (localRecorder && !localRecorder.isActive) {
        startRecorder(localRecorder);
      }
    }

    // Add/update remote stream recorders
    remoteStreams.forEach((stream, participantId) => {
      if (!recordersRef.current.has(participantId)) {
        const displayName = getParticipantName(participantId);
        const recorder = createRecorder(participantId, displayName, stream);
        recordersRef.current.set(participantId, recorder);
      }
      const recorder = recordersRef.current.get(participantId);
      if (recorder && !recorder.isActive) {
        startRecorder(recorder);
      }
    });

    // Remove recorders for participants that left
    recordersRef.current.forEach((recorder, participantId) => {
      if (participantId !== localParticipantId && !remoteStreams.has(participantId)) {
        cleanupRecorder(recorder);
        recordersRef.current.delete(participantId);
      }
    });
  }, [
    aiTranscriptionIsActive,
    aiTranscriptionIsPaused,
    aiTranscriptionStartedAt,
    localStream,
    localParticipantId,
    localDisplayName,
    remoteStreams,
    getParticipantName,
    createRecorder,
    startRecorder,
    stopRecorder,
    cleanupRecorder,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recordersRef.current.forEach((recorder) => {
        cleanupRecorder(recorder);
      });
      recordersRef.current.clear();
    };
  }, [cleanupRecorder]);

  // Stop transcription and send to AI service
  const stopAndGetTranscription = useCallback(async (): Promise<{
    success: boolean;
    transcript?: unknown;
    error?: string;
  }> => {
    devLog(`stopAndGetTranscription called, recorders count: ${recordersRef.current.size}`);

    // Log state of each recorder
    recordersRef.current.forEach((recorder, id) => {
      devLog(`Recorder ${id}: isActive=${recorder.isActive}, chunks=${recorder.audioChunks.length}, mediaRecorder=${recorder.mediaRecorder?.state}`);
    });

    // Stop all recorders first
    recordersRef.current.forEach((recorder) => {
      stopRecorder(recorder);
    });

    // Wait for final data to be collected
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Log after stopping
    devLog(`After stopping recorders:`);
    recordersRef.current.forEach((recorder, id) => {
      devLog(`Recorder ${id}: chunks=${recorder.audioChunks.length}`);
    });

    // Build audio data from recorders
    const audioData: Array<{
      participantId: string;
      displayName: string;
      audioBlob: Blob | null;
      segments: Array<{ startTime: number; endTime: number | null }>;
    }> = [];

    recordersRef.current.forEach((recorder) => {
      const audioBlob =
        recorder.audioChunks.length > 0
          ? new Blob(recorder.audioChunks, { type: "audio/webm;codecs=opus" })
          : null;

      audioData.push({
        participantId: recorder.participantId,
        displayName: recorder.displayName,
        audioBlob,
        segments: recorder.segments,
      });
    });

    // Check if we have any audio
    const hasAudio = audioData.some((d) => d.audioBlob && d.audioBlob.size > 0);
    if (!hasAudio) {
      return { success: false, error: "No audio data collected" };
    }

    try {
      // Build form data for AI service
      const formData = new FormData();
      formData.append("callId", callId || "");
      formData.append("recordingStartTime", recordingStartTimeRef.current.toString());

      // Build tracks metadata with segment timing for accurate timestamps
      const tracksMeta: Array<{
        participantId: string;
        displayName: string;
        hasAudio: boolean;
        segments: Array<{ startTime: number; endTime: number | null }>;
      }> = [];

      audioData.forEach((track) => {
        const hasTrackAudio = track.audioBlob !== null && track.audioBlob.size > 0;
        tracksMeta.push({
          participantId: track.participantId,
          displayName: track.displayName,
          hasAudio: hasTrackAudio,
          segments: track.segments,
        });

        if (hasTrackAudio && track.audioBlob) {
          formData.append(
            `audio_${track.participantId}`,
            track.audioBlob,
            `${track.participantId}.webm`
          );
        }
      });

      formData.append("tracks", JSON.stringify(tracksMeta));

      devLog("Sending to AI service:", {
        callId,
        tracks: tracksMeta.map(t => ({ ...t, segmentCount: t.segments.length })),
      });

      // Send to AI service
      const response = await fetch(`${AI_SERVICE_URL}/api/recordings/transcribe-tracks`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        return { success: false, error: data.error || "Transcription failed" };
      }

      devLog("Success:", data);
      return { success: true, transcript: data.data?.structuredTranscript };
    } catch (error) {
      devError("Error sending to AI service:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Transcription failed",
      };
    }
  }, [callId, stopRecorder]);

  return {
    isActive: aiTranscriptionIsActive,
    isPaused: aiTranscriptionIsPaused,
    stopAndGetTranscription,
  };
}
