"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

interface VideoPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  title?: string;
}

// Global modal counter for managing body overflow
const MODAL_COUNT_KEY = "data-modal-count";

const incrementModalCount = () => {
  const current = parseInt(document.body.getAttribute(MODAL_COUNT_KEY) || "0", 10);
  document.body.setAttribute(MODAL_COUNT_KEY, String(current + 1));
  if (current === 0) {
    document.body.style.overflow = "hidden";
  }
};

const decrementModalCount = () => {
  const current = parseInt(document.body.getAttribute(MODAL_COUNT_KEY) || "0", 10);
  const next = Math.max(0, current - 1);
  document.body.setAttribute(MODAL_COUNT_KEY, String(next));
  if (next === 0) {
    document.body.style.overflow = "unset";
  }
};

export function VideoPlayerModal({ isOpen, onClose, videoUrl, title }: VideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      incrementModalCount();
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      if (isOpen) {
        decrementModalCount();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      {/* Modal Container */}
      <div className="relative w-full max-w-6xl mx-4">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute -top-12 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          aria-label="Close video player"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Title */}
        {title && (
          <div className="mb-4 text-center">
            <h2 className="text-xl font-semibold text-white">{title}</h2>
          </div>
        )}

        {/* Video Player */}
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            autoPlay
            className="h-full w-full"
            controlsList="nodownload"
          >
            Your browser does not support the video tag.
          </video>
        </div>

        {/* Hint */}
        <p className="mt-4 text-center text-sm text-white/40">
          Press ESC to close
        </p>
      </div>

      {/* Click outside to close */}
      <div
        className="absolute inset-0 -z-10"
        onClick={onClose}
        aria-hidden="true"
      />
    </div>
  );
}
