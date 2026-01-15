"use client";

import { X, Download, CheckCircle, XCircle } from "lucide-react";
import { useEffect } from "react";

interface DownloadProgressProps {
  fileName: string;
  progress: number;
  status: "downloading" | "completed" | "failed";
  onClose: () => void;
}

export function DownloadProgress({ fileName, progress, status, onClose }: DownloadProgressProps) {
  // Auto-close after 3 seconds when completed or failed
  useEffect(() => {
    if (status === "completed" || status === "failed") {
      const timer = setTimeout(onClose, 3000);
      return () => clearTimeout(timer);
    }
  }, [status, onClose]);

  return (
    <div className="fixed bottom-6 right-6 z-50 w-80 overflow-hidden rounded-xl border border-white/10 bg-black/90 backdrop-blur-sm shadow-2xl">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            {status === "downloading" && (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/20 flex-shrink-0">
                <Download className="h-5 w-5 text-blue-400 animate-bounce" />
              </div>
            )}
            {status === "completed" && (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-500/20 flex-shrink-0">
                <CheckCircle className="h-5 w-5 text-green-400" />
              </div>
            )}
            {status === "failed" && (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500/20 flex-shrink-0">
                <XCircle className="h-5 w-5 text-red-400" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{fileName}</p>
              <p className="text-xs text-white/50 mt-0.5">
                {status === "downloading" && `${progress}% downloaded`}
                {status === "completed" && "Download complete"}
                {status === "failed" && "Download failed"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-md text-white/40 transition-colors hover:bg-white/10 hover:text-white flex-shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        {status === "downloading" && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
