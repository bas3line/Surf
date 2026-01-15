"use client";

import { FiX } from "react-icons/fi";
import { toast } from "sonner";

interface DismissibleToastProps {
  message: string;
  toastId: string | number;
}

export const DismissibleToast = ({
  message,
  toastId,
}: DismissibleToastProps) => {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-lg">
      <p className="text-sm text-gray-900">{message}</p>
      <button
        onClick={() => toast.dismiss(toastId)}
        className="flex-shrink-0 rounded-full p-1 hover:bg-gray-100 transition-colors text-gray-500"
        aria-label="Dismiss notification"
      >
        <FiX className="h-4 w-4" />
      </button>
    </div>
  );
};

// Helper function to show a dismissible toast
export const showDismissibleToast = (
  message: string,
  options?: {
    duration?: number;
  }
) => {
  const toastId = toast.custom(
    (id) => (
      <DismissibleToast
        message={message}
        toastId={id}
      />
    ),
    {
      duration: options?.duration ?? 5000, // Default 5 seconds instead of Infinity
    }
  );
  return toastId;
};
