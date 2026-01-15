// Helper to get CSRF token from cookie
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/csrf_token=([^;]+)/);
  return match?.[1] ?? null;
}

/**
 * Generate thumbnail from video file using HTML5 video element
 * @param videoFile - Video file to generate thumbnail from
 * @param seekTo - Time in seconds to seek to for thumbnail (default: 1s)
 * @returns Promise<Blob> - Thumbnail image as blob
 */
export async function generateVideoThumbnail(
  videoFile: File,
  seekTo: number = 1.0
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    if (!context) {
      reject(new Error("Could not get canvas context"));
      return;
    }

    let hasResolved = false;
    let timeoutId: NodeJS.Timeout | null = null;

    // Event handlers - defined first so cleanup can remove them
    const onLoadedMetadata = () => {
      if (hasResolved) return;

      // Seek to specified time or 1 second (whichever is smaller)
      const targetTime = Math.min(seekTo, Math.max(0, video.duration - 0.5));
      video.currentTime = targetTime;
    };

    const onSeeked = () => {
      if (hasResolved) return;

      try {
        // Set canvas size to video dimensions (max 640px width for smaller file size)
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / video.videoWidth);
        canvas.width = video.videoWidth * scale;
        canvas.height = video.videoHeight * scale;

        // Draw video frame to canvas
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Convert canvas to blob with JPEG
        canvas.toBlob(
          (blob) => {
            if (blob && !hasResolved) {
              hasResolved = true;
              cleanup();
              resolve(blob);
            } else if (!hasResolved) {
              hasResolved = true;
              cleanup();
              reject(new Error("Failed to create thumbnail blob"));
            }
          },
          "image/jpeg",
          0.95
        );
      } catch (error) {
        if (!hasResolved) {
          hasResolved = true;
          cleanup();
          reject(error);
        }
      }
    };

    const onError = () => {
      if (!hasResolved) {
        hasResolved = true;
        cleanup();
        reject(new Error(`Failed to load video: ${video.error?.message || "Unknown error"}`));
      }
    };

    const cleanup = () => {
      // Clear timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      // Remove event listeners
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);

      // Revoke object URL and clean up video element
      if (video.src) {
        URL.revokeObjectURL(video.src);
        video.src = "";
      }
      video.remove();
    };

    // Set up timeout with proper cleanup
    timeoutId = setTimeout(() => {
      if (!hasResolved) {
        hasResolved = true;
        cleanup();
        reject(new Error("Thumbnail generation timed out"));
      }
    }, 10000); // 10 second timeout

    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";

    // Attach event listeners
    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);

    // Load video
    const url = URL.createObjectURL(videoFile);
    video.src = url;
    video.load();
  });
}

/**
 * Upload thumbnail to API
 * @param recordingId - Recording ID
 * @param thumbnailBlob - Thumbnail image blob
 * @param apiUrl - API base URL
 * @returns Promise with upload result
 */
export async function uploadThumbnail(
  recordingId: string,
  thumbnailBlob: Blob,
  apiUrl: string
): Promise<{ success: boolean; thumbnailUrl: string }> {
  // Get file extension from blob MIME type
  const getExtensionFromMimeType = (mimeType: string): string => {
    const mimeToExt: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
    };
    return mimeToExt[mimeType] || "jpg"; // Default to jpg
  };

  const extension = getExtensionFromMimeType(thumbnailBlob.type);
  const fileName = `thumbnail.${extension}`;

  const formData = new FormData();
  formData.append("thumbnail", thumbnailBlob, fileName);

  const csrfToken = getCsrfToken();
  const response = await fetch(`${apiUrl}/api/recording/thumbnail/${recordingId}`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...(csrfToken && { "x-csrf-token": csrfToken }),
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to upload thumbnail");
  }

  return response.json();
}
