"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@surf/ui/components/card";
import { Button } from "@surf/ui/components/button";
import { useRouter } from "next/navigation";
import { Clock, Users, MessageSquare, Video, Download, ArrowLeft, Play, Trash2, FileText, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@surf/ui/components/avatar";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { DownloadProgress } from "@/components/download-progress";
import { VideoPlayerModal } from "@/components/modal/video-player-modal";
import { DeleteRecordingModal } from "@/components/modal/delete-recording-modal";

// Helper to get CSRF token from cookie
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/csrf_token=([^;]+)/);
  return match?.[1] ?? null;
}

interface CallSummaryProps {
  callId: string;
}

interface Participant {
  id: string;
  name: string;
  email: string;
  image: string | null;
  joinedAt: Date;
  leftAt: Date | null;
}

interface Recording {
  id: string;
  fileName?: string | null;
  storageUrl?: string | null;
  thumbnailUrl?: string | null;
  duration?: number | null;
  fileSize?: number | null;
  status: string;
  startedAt: Date;
  endedAt: Date | null;
}

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

interface CallSummaryData {
  call: {
    id: string;
    name: string;
    createdAt: Date;
    endedAt: Date;
    duration: number;
  };
  participants: Participant[];
  participantCount: number;
  recordings: Recording[];
  chatMessageCount: number;
  aiTranscript: TranscriptEntry[] | null;
}

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1284";

export function CallSummary({ callId }: CallSummaryProps) {
  const router = useRouter();
  const [summary, setSummary] = useState<CallSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadState, setDownloadState] = useState<{
    isVisible: boolean;
    fileName: string;
    progress: number;
    status: "downloading" | "completed" | "failed";
  } | null>(null);
  const [videoModal, setVideoModal] = useState<{ isOpen: boolean; url: string; title: string }>({
    isOpen: false,
    url: "",
    title: "",
  });
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    recording: Recording | null;
    isDeleting: boolean;
  }>({ isOpen: false, recording: null, isDeleting: false });
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/calls/${callId}/summary`, {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch call summary");
        }

        const data = await response.json();
        setSummary(data);
      } catch (error) {
        console.error("Error fetching call summary:", error);
        alertToast.error("Failed to load call summary");
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [callId]);

  const formatDuration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    }
    return `${minutes}m ${seconds % 60}s`;
  };

  const formatFileSize = (bytes: number | null | undefined) => {
    if (bytes == null) return "Unknown size";
    const mb = bytes / (1024 * 1024);
    if (mb > 1024) {
      return `${(mb / 1024).toFixed(2)} GB`;
    }
    return `${mb.toFixed(2)} MB`;
  };

  const handlePlay = async (recording: Recording) => {
    try {
      const response = await fetch(`${API_BASE}/api/recording/download/${recording.id}`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to get video URL");
      }

      const data = await response.json();
      if (data.url) {
        setVideoModal({
          isOpen: true,
          url: data.url,
          title: recording.fileName || `Recording ${recording.id.slice(0, 8)}`,
        });
      }
    } catch (err) {
      console.error("Error loading video:", err);
      alertToast.error("Failed to load recording");
    }
  };

  const handleDownload = async (recording: Recording) => {
    const fileName = recording.fileName || `recording-${recording.id}.webm`;

    try {
      // Show download progress UI
      setDownloadState({
        isVisible: true,
        fileName,
        progress: 0,
        status: "downloading",
      });

      // Fetch with progress tracking
      const response = await fetch(`${API_BASE}/api/recording/stream/${recording.id}`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to fetch recording");
      }

      const contentLength = response.headers.get("content-length");
      const total = contentLength ? parseInt(contentLength, 10) : 0;

      if (!response.body) {
        throw new Error("Response body is null");
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let receivedLength = 0;

      // Read the stream with progress tracking
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        chunks.push(value);
        receivedLength += value.length;

        // Update progress
        if (total > 0) {
          const progress = Math.round((receivedLength / total) * 100);
          setDownloadState({
            isVisible: true,
            fileName,
            progress,
            status: "downloading",
          });
        }
      }

      // Combine chunks into single array
      const blob = new Blob(chunks as BlobPart[]);

      // Create download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Show completed state
      setDownloadState({
        isVisible: true,
        fileName,
        progress: 100,
        status: "completed",
      });
    } catch (err) {
      console.error("Error downloading:", err);
      setDownloadState((prev) => prev ? { ...prev, status: "failed" } : null);
      alertToast.error("Failed to download recording");
    }
  };

  const handleDeleteClick = (recording: Recording) => {
    setDeleteModal({ isOpen: true, recording, isDeleting: false });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal.recording) return;

    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));

    try {
      const csrfToken = getCsrfToken();
      const response = await fetch(`${API_BASE}/api/recording/${deleteModal.recording.id}`, {
        method: "DELETE",
        headers: {
          ...(csrfToken && { "x-csrf-token": csrfToken }),
        },
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to delete recording");
      }

      alertToast.success("Recording deleted");

      // Remove recording from summary
      setSummary((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          recordings: prev.recordings.filter((r) => r.id !== deleteModal.recording?.id),
        };
      });

      setDeleteModal({ isOpen: false, recording: null, isDeleting: false });
    } catch (err) {
      console.error("Error deleting:", err);
      alertToast.error("Failed to delete recording");
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  const handleDeleteCancel = () => {
    if (!deleteModal.isDeleting) {
      setDeleteModal({ isOpen: false, recording: null, isDeleting: false });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading call summary...</p>
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Error</CardTitle>
            <CardDescription>Failed to load call summary</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => router.push("/app/call")} className="w-full">
              Back to Calls
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            onClick={() => router.push("/app/call")}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Calls
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{summary.call.name}</CardTitle>
            <CardDescription>
              Call Summary - Ended on{" "}
              {new Date(summary.call.endedAt).toLocaleString()}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                <div className="p-2 rounded-full bg-primary/10">
                  <Clock className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Duration</p>
                  <p className="text-lg font-semibold">
                    {formatDuration(summary.call.duration)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                <div className="p-2 rounded-full bg-primary/10">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Participants</p>
                  <p className="text-lg font-semibold">
                    {summary.participantCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                <div className="p-2 rounded-full bg-primary/10">
                  <MessageSquare className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Messages</p>
                  <p className="text-lg font-semibold">
                    {summary.chatMessageCount}
                  </p>
                </div>
              </div>
            </div>

            {summary.recordings.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Video className="h-5 w-5" />
                  <h3 className="text-lg font-semibold">Recordings</h3>
                </div>
                <div className="space-y-3">
                  {summary.recordings.map((recording) => (
                    <div
                      key={recording.id}
                      className="group flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="relative w-24 h-16 rounded overflow-hidden bg-muted flex items-center justify-center">
                          {recording.thumbnailUrl ? (
                            <img
                              src={recording.thumbnailUrl}
                              alt="Recording thumbnail"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Video className="h-6 w-6 text-muted-foreground" />
                          )}
                          {recording.status === "completed" && recording.storageUrl && (
                            <button
                              onClick={() => handlePlay(recording)}
                              className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100"
                            >
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/30">
                                <Play className="h-4 w-4 text-white" fill="white" />
                              </div>
                            </button>
                          )}
                        </div>
                        <div>
                          <p className="font-medium">{recording.fileName || `Recording ${recording.id.slice(0, 8)}`}</p>
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            {recording.duration != null && (
                              <span>
                                {formatDuration(recording.duration * 1000)}
                              </span>
                            )}
                            {recording.fileSize != null && (
                              <span>{formatFileSize(recording.fileSize)}</span>
                            )}
                            <span className="capitalize">{recording.status}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {recording.status === "completed" && recording.storageUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownload(recording)}
                            className="gap-2"
                          >
                            <Download className="h-4 w-4" />
                            Download
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteClick(recording)}
                          className="gap-2 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20"
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {summary.aiTranscript && summary.aiTranscript.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-purple-500" />
                    <h3 className="text-lg font-semibold">AI Transcript</h3>
                    <span className="text-xs bg-purple-500/10 text-purple-500 px-2 py-0.5 rounded-full">
                      {summary.aiTranscript.length} segments
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTranscriptExpanded(!transcriptExpanded)}
                      className="gap-2"
                    >
                      {transcriptExpanded ? (
                        <>
                          <ChevronUp className="h-4 w-4" />
                          Collapse
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-4 w-4" />
                          Expand
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <div
                  className="rounded-lg border bg-card overflow-hidden transition-all duration-300"
                  style={{ maxHeight: transcriptExpanded ? '600px' : '192px' }}
                >
                  <div className="p-4 space-y-3 overflow-auto" style={{ maxHeight: transcriptExpanded ? '584px' : '176px' }}>
                    {summary.aiTranscript.map((entry, idx) => {
                      const minutes = Math.floor(entry.timestamp / 60);
                      const seconds = Math.floor(entry.timestamp % 60);
                      const timeStr = `${minutes}:${seconds.toString().padStart(2, "0")}`;

                      return (
                        <div key={idx} className="flex gap-3">
                          <div className="shrink-0 w-12 text-right">
                            <span className="text-xs text-muted-foreground font-mono">{timeStr}</span>
                          </div>
                          <div className="flex-1">
                            <span className="text-xs font-medium text-purple-500 mr-2">
                              {entry.speaker}:
                            </span>
                            <span className="text-sm text-muted-foreground">{entry.text}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    This transcript was generated by AI during the meeting.
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        // Download transcript as text file
                        const content = `# Transcript: ${summary.call.name}\nDate: ${new Date(summary.call.endedAt).toLocaleDateString()}\n\n` +
                          summary.aiTranscript!.map((entry) => {
                            const minutes = Math.floor(entry.timestamp / 60);
                            const seconds = Math.floor(entry.timestamp % 60);
                            const timeStr = `[${minutes}:${seconds.toString().padStart(2, "0")}]`;
                            return `${timeStr} ${entry.speaker}: ${entry.text}`;
                          }).join("\n\n");

                        const blob = new Blob([content], { type: "text/plain" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `${summary.call.name.replace(/\s+/g, "-").toLowerCase()}-transcript.txt`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        alertToast.success("Transcript downloaded");
                      }}
                      className="gap-2"
                    >
                      <Download className="h-4 w-4" />
                      Download
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push("/app/ai-notes")}
                      className="gap-2"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Generate Notes in AI Notes
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Participants</h3>
              <div className="space-y-2">
                {summary.participants.map((participant) => (
                  <div
                    key={participant.id}
                    className="flex items-center justify-between p-3 rounded-lg border bg-card"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarImage src={participant.image || undefined} />
                        <AvatarFallback>
                          {participant.name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{participant.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {participant.email}
                        </p>
                      </div>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      <p>
                        Joined: {new Date(participant.joinedAt).toLocaleTimeString()}
                      </p>
                      {participant.leftAt && (
                        <p>
                          Left: {new Date(participant.leftAt).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Video Player Modal */}
      <VideoPlayerModal
        isOpen={videoModal.isOpen}
        onClose={() => setVideoModal({ isOpen: false, url: "", title: "" })}
        videoUrl={videoModal.url}
        title={videoModal.title}
      />

      {/* Download Progress */}
      {downloadState && downloadState.isVisible && (
        <DownloadProgress
          fileName={downloadState.fileName}
          progress={downloadState.progress}
          status={downloadState.status}
          onClose={() => setDownloadState(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <DeleteRecordingModal
        isOpen={deleteModal.isOpen}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        recordingName={deleteModal.recording?.fileName || undefined}
        isDeleting={deleteModal.isDeleting}
      />
    </div>
  );
}
