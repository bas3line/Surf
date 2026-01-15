"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect, useState } from "react";

interface DeleteRecordingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  recordingName?: string;
  isDeleting?: boolean;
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

export function DeleteRecordingModal({
  isOpen,
  onClose,
  onConfirm,
  recordingName,
  isDeleting = false,
}: DeleteRecordingModalProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Trigger animation after mount
      setTimeout(() => setIsVisible(true), 10);
    } else {
      setIsVisible(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) {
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
  }, [isOpen, onClose, isDeleting]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-300 ${
        isVisible ? "bg-black/60 backdrop-blur-sm" : "bg-black/0 backdrop-blur-none"
      }`}
    >
      <div
        className={`relative w-full max-w-md bg-black border border-white/10 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ${
          isVisible ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
      >
        {/* Header */}
        <div className="relative p-6 border-b border-white/5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5 flex-shrink-0">
              <AlertTriangle className="h-6 w-6 text-white/60" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-semibold text-white">Delete Recording</h2>
              <p className="mt-1 text-sm text-white/40">
                This action cannot be undone
              </p>
            </div>
            {!isDeleting && (
              <button
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-all duration-200 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          <p className="text-white/70 leading-relaxed">
            Are you sure you want to delete{" "}
            {recordingName ? (
              <span className="font-medium text-white">"{recordingName}"</span>
            ) : (
              "this recording"
            )}
            ?
          </p>
          <p className="mt-3 text-sm text-white/40">
            The recording and its thumbnail will be permanently removed from storage.
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="flex-1 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:bg-white/[0.06] hover:border-white/20 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:bg-white/[0.15] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>

        {/* ESC hint */}
        {!isDeleting && (
          <p className="px-6 pb-4 text-center text-xs text-white/25">
            Press ESC to cancel
          </p>
        )}
      </div>

      {/* Backdrop click to close */}
      {!isDeleting && (
        <div
          className="absolute inset-0 -z-10"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
