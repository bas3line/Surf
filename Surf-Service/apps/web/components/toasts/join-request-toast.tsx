"use client";

import { Button } from "@surf/ui/components/button";
import { UserProfile } from "@surf/ui/components/use-profile";
import { toast } from "sonner";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { FiCheck, FiX, FiClock } from "react-icons/fi";
import { useState } from "react";

interface JoinRequestToastProps {
  requestId: string;
  userId: string;
  userName: string;
  userEmail: string;
  callId: string;
  toastId: string | number;
  onApprove?: () => void;
  onReject?: () => void;
}

export const JoinRequestToast = ({
  requestId,
  userId,
  userName,
  userEmail,
  callId,
  toastId,
  onApprove,
  onReject,
}: JoinRequestToastProps) => {
  const [loading, setLoading] = useState(false);

  const handleApprove = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/approve-join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ requesterId: userId }),
        }
      );

      if (response.ok) {
        toast.dismiss(toastId);
        alertToast.success(`${userName} has been approved to join`);
        onApprove?.();
      } else {
        try {
          const data = await response.json();
          alertToast.error(data.error || "Failed to approve request");
        } catch {
          alertToast.error("Failed to approve request");
        }
      }
    } catch (error) {
      console.error("Error approving join request:", error);
      alertToast.error("Failed to approve request");
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/reject-join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ requesterId: userId }),
        }
      );

      if (response.ok) {
        toast.dismiss(toastId);
        alertToast.success(`${userName}'s request has been rejected`);
        onReject?.();
      } else {
        try {
          const data = await response.json();
          alertToast.error(data.error || "Failed to reject request");
        } catch {
          alertToast.error("Failed to reject request");
        }
      }
    } catch (error) {
      console.error("Error rejecting join request:", error);
      alertToast.error("Failed to reject request");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-sidebar flex w-full max-w-sm flex-col gap-3 rounded-lg border p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <UserProfile
          name={userName}
          url={undefined}
          size="sm"
          className="border-inset-accent border flex-shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            Join Request
          </p>
          <p className="text-sm text-foreground">
            <span className="font-medium">{userName}</span> wants to join
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {userEmail}
          </p>
        </div>
        <button
          onClick={() => toast.dismiss(toastId)}
          className="flex-shrink-0 rounded-full p-1 hover:bg-muted transition-colors text-muted-foreground"
          aria-label="Dismiss notification"
        >
          <FiX className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={handleApprove}
          disabled={loading}
          className="flex-1"
        >
          <FiCheck className="mr-1 h-3 w-3" />
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={handleReject}
          disabled={loading}
          className="flex-1"
        >
          <FiX className="mr-1 h-3 w-3" />
          Reject
        </Button>
      </div>
    </div>
  );
};

// Helper function to show a join request toast
export const showJoinRequestToast = (
  request: {
    id: string;
    userId: string;
    userName: string;
    userEmail: string;
  },
  callId: string,
  callbacks?: {
    onApprove?: () => void;
    onReject?: () => void;
  }
) => {
  const toastId = toast.custom(
    (id) => (
      <JoinRequestToast
        requestId={request.id}
        userId={request.userId}
        userName={request.userName}
        userEmail={request.userEmail}
        callId={callId}
        toastId={id}
        onApprove={callbacks?.onApprove}
        onReject={callbacks?.onReject}
      />
    ),
    {
      duration: Infinity,
      position: "bottom-right",
    }
  );
  return toastId;
};
