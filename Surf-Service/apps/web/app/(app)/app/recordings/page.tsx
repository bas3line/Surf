"use client";

import { useSession } from "@/components/providers/session";
import { Icons } from "@surf/ui/components/icons";
import HoverPlayCard from "@surf/ui/components/hover-play-card";
import { format, formatDistanceToNow } from "date-fns";
import { Clock, Download, Play, Search, Trash2, Video, Loader2, AlertCircle } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { VideoPlayerModal } from "@/components/modal/video-player-modal";
import { DeleteRecordingModal } from "@/components/modal/delete-recording-modal";
import { DownloadProgress } from "@/components/download-progress";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1284";

// Helper to get CSRF token from cookie
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/csrf_token=([^;]+)/);
  return match?.[1] ?? null;
}

interface Recording {
  id: string;
  callId: string;
  callName?: string;
  fileName?: string;
  fileSize?: number;
  duration?: number;
  status: "recording" | "processing" | "completed" | "failed";
  storageUrl?: string;
  thumbnailUrl?: string;
  transcription?: string;
  startedAt: string;
  endedAt?: string;
  expiresAt?: string;
}

function formatDuration(seconds: number | undefined): string {
  if (!seconds) return "0:00";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

function formatFileSize(bytes: number | undefined): string {
  if (!bytes) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb > 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(2)} MB`;
}

export default function RecordingsPage() {
  const session = useSession();
  const [searchQuery, setSearchQuery] = useState("");
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoModal, setVideoModal] = useState<{ isOpen: boolean; url: string; title: string }>({
    isOpen: false,
    url: "",
    title: "",
  });
  const [downloadState, setDownloadState] = useState<{
    isVisible: boolean;
    fileName: string;
    progress: number;
    status: "downloading" | "completed" | "failed";
  } | null>(null);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    recording: Recording | null;
    isDeleting: boolean;
  }>({ isOpen: false, recording: null, isDeleting: false });
  const [inlineVideoUrls, setInlineVideoUrls] = useState<Record<string, string>>({});
  const [loadingVideoId, setLoadingVideoId] = useState<string | null>(null);

  const fetchRecordings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`${API_BASE}/api/recording/my`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to fetch recordings");
      }

      const data = await response.json();
      setRecordings(data.recordings || []);
    } catch (err) {
      console.error("Error fetching recordings:", err);
      setError(err instanceof Error ? err.message : "Failed to load recordings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecordings();
  }, [fetchRecordings]);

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
          title: recording.callName || recording.fileName || `Recording ${recording.id.slice(0, 8)}`,
        });
      }
    } catch (err) {
      console.error("Error loading video:", err);
      alertToast.error("Failed to load recording");
    }
  };

  const loadInlineVideo = async (recording: Recording) => {
    if (inlineVideoUrls[recording.id]) return;

    try {
      setLoadingVideoId(recording.id);
      const response = await fetch(`${API_BASE}/api/recording/download/${recording.id}`, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to get video URL");
      }

      const data = await response.json();
      if (data.url) {
        setInlineVideoUrls((prev) => ({ ...prev, [recording.id]: data.url }));
      }
    } catch (err) {
      console.error("Error loading video URL:", err);
      alertToast.error("Failed to load video preview");
    } finally {
      setLoadingVideoId(null);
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
      setRecordings((prev) => prev.filter((r) => r.id !== deleteModal.recording?.id));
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

  const filteredRecordings = recordings.filter((r) =>
    (r.callName || r.fileName || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const completedCount = recordings.filter((r) => r.status === "completed").length;
  const withTranscriptCount = recordings.filter((r) => r.transcription).length;

  if (loading) {
    return (
      <div className="flex h-full flex-col bg-background overflow-hidden items-center justify-center">
        <Loader2 className="h-8 w-8 text-muted-foreground animate-spin" />
        <p className="text-muted-foreground mt-4">Loading recordings...</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Recordings</h1>
          <p className="text-xs text-muted-foreground">
            {recordings.length} recordings • {withTranscriptCount} with transcripts
          </p>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
          {/* Error State */}
          {error && (
            <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-400">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <p className="text-sm">{error}</p>
              <button
                onClick={fetchRecordings}
                className="ml-auto text-xs underline hover:no-underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search recordings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-border bg-muted/20 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-border/80 focus:outline-none focus:ring-0"
            />
          </div>

          {/* Recordings List */}
          {filteredRecordings.length > 0 ? (
            <div className="space-y-3 sm:space-y-4">
              {filteredRecordings.map((recording) => (
                <div
                  key={recording.id}
                  className="group relative overflow-hidden rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-3 sm:p-5 transition-all duration-300 hover:border-border/80 hover:bg-muted/40"
                >
                  <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                    {/* Video Preview / Thumbnail */}
                    <div className="relative w-full sm:w-48 h-32 sm:h-28 rounded-lg overflow-hidden bg-muted/50 flex items-center justify-center flex-shrink-0">
                      {inlineVideoUrls[recording.id] ? (
                        <HoverPlayCard
                          src={inlineVideoUrls[recording.id]!}
                          poster={recording.thumbnailUrl}
                          className="w-full h-full"
                          loop={false}
                          onPlayClick={() => handlePlay(recording)}
                        />
                      ) : recording.thumbnailUrl ? (
                        <>
                          <img
                            src={recording.thumbnailUrl}
                            alt="Recording thumbnail"
                            className="w-full h-full object-cover"
                          />
                          {recording.status === "completed" && recording.storageUrl && (
                            <button
                              onClick={() => loadInlineVideo(recording)}
                              disabled={loadingVideoId === recording.id}
                              className="absolute inset-0 flex items-center justify-center bg-black/40 sm:opacity-0 transition-opacity sm:group-hover:opacity-100"
                            >
                              {loadingVideoId === recording.id ? (
                                <Loader2 className="h-6 w-6 text-white animate-spin" />
                              ) : (
                                <div className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-foreground/20 backdrop-blur-sm">
                                  <Play className="h-5 w-5 sm:h-4 sm:w-4 text-foreground" fill="currentColor" />
                                </div>
                              )}
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <Video className="h-8 sm:h-6 w-8 sm:w-6 text-muted-foreground/50" />
                          {recording.status === "completed" && recording.storageUrl && (
                            <button
                              onClick={() => loadInlineVideo(recording)}
                              disabled={loadingVideoId === recording.id}
                              className="absolute inset-0 flex items-center justify-center bg-black/40 sm:opacity-0 transition-opacity sm:group-hover:opacity-100"
                            >
                              {loadingVideoId === recording.id ? (
                                <Loader2 className="h-6 w-6 text-white animate-spin" />
                              ) : (
                                <div className="flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-foreground/20 backdrop-blur-sm">
                                  <Play className="h-5 w-5 sm:h-4 sm:w-4 text-foreground" fill="currentColor" />
                                </div>
                              )}
                            </button>
                          )}
                        </>
                      )}
                      {recording.status === "processing" && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                          <Loader2 className="h-5 w-5 text-muted-foreground animate-spin" />
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="text-base sm:text-lg font-medium text-foreground/90 truncate">
                            {recording.callName || recording.fileName || `Recording ${recording.id.slice(0, 8)}`}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {format(new Date(recording.startedAt), "MMM d, yyyy")}
                            </span>
                            {recording.fileSize && (
                              <>
                                <span className="hidden sm:inline">•</span>
                                <span>{formatFileSize(recording.fileSize)}</span>
                              </>
                            )}
                            {recording.duration && (
                              <>
                                <span className="hidden sm:inline">•</span>
                                <span>{formatDuration(recording.duration)}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 mt-2 sm:mt-0">
                          {recording.status === "completed" && (
                            <button
                              onClick={() => handleDownload(recording)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground/80"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteClick(recording)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground transition-colors hover:bg-red-500/20 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Transcription Preview */}
                      {recording.transcription && (
                        <div className="mt-2 sm:mt-3 rounded-lg border border-border/50 bg-muted/20 p-2 sm:p-3">
                          <div className="flex items-center gap-2 mb-1 sm:mb-1.5">
                            <Icons.aiNotesIcon className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                            <span className="text-[10px] sm:text-xs font-medium text-muted-foreground">Transcript</span>
                          </div>
                          <p className="text-xs sm:text-sm text-foreground/60 line-clamp-2">
                            {recording.transcription}
                          </p>
                        </div>
                      )}

                      {/* Status Tags */}
                      <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-xs ${
                            recording.status === "completed"
                              ? "bg-green-500/20 text-green-400"
                              : recording.status === "processing"
                                ? "bg-amber-500/20 text-amber-400"
                                : recording.status === "failed"
                                  ? "bg-red-500/20 text-red-400"
                                  : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {recording.status === "completed"
                            ? "Ready"
                            : recording.status === "processing"
                              ? "Processing..."
                              : recording.status === "failed"
                                ? "Failed"
                                : "Recording"}
                        </span>
                        {recording.transcription && (
                          <span className="rounded-full bg-muted px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-xs text-muted-foreground">
                            Transcript
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-48 sm:h-64 flex-col items-center justify-center rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-4">
              <Icons.recordingsIcon className="h-10 w-10 sm:h-12 sm:w-12 text-muted-foreground/50 mb-3 sm:mb-4" />
              <h3 className="text-base sm:text-lg font-medium text-foreground/70 mb-1">No recordings found</h3>
              <p className="text-xs sm:text-sm text-muted-foreground text-center max-w-xs">
                {searchQuery
                  ? "Try adjusting your search query"
                  : "Your call recordings will appear here once you start recording meetings"}
              </p>
            </div>
          )}
        </div>
      </main>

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
        recordingName={deleteModal.recording?.callName || deleteModal.recording?.fileName}
        isDeleting={deleteModal.isDeleting}
      />
    </div>
  );
}
