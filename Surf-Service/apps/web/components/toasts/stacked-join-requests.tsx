"use client";

import { Button } from "@surf/ui/components/button";
import { UserProfile } from "@surf/ui/components/use-profile";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { FiCheck, FiX, FiUsers, FiChevronUp, FiChevronDown } from "react-icons/fi";
import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@surf/ui/lib/utils";
import { AnimatePresence, motion } from "framer-motion";

interface JoinRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  timestamp?: Date;
}

interface StackedJoinRequestsProps {
  requests: JoinRequest[];
  callId: string;
  onApprove: (userId: string) => void;
  onReject: (userId: string) => void;
  onDismiss: (userId: string) => void;
}

export const StackedJoinRequests = ({
  requests,
  callId,
  onApprove,
  onReject,
  onDismiss,
}: StackedJoinRequestsProps) => {
  const [expanded, setExpanded] = useState(false);
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Only show the last 3 requests when stacked
  const visibleRequests = expanded ? requests : requests.slice(-3);
  const hasMoreRequests = requests.length > 3;

  // Close expanded view when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };

    if (expanded) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [expanded]);

  const handleApprove = async (request: JoinRequest) => {
    setLoadingUserId(request.userId);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/approve-join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ requesterId: request.userId }),
        }
      );

      if (response.ok) {
        alertToast.success(`${request.userName} has been approved`);
        onApprove(request.userId);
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
      setLoadingUserId(null);
    }
  };

  const handleReject = async (request: JoinRequest) => {
    setLoadingUserId(request.userId);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/reject-join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ requesterId: request.userId }),
        }
      );

      if (response.ok) {
        alertToast.success(`${request.userName}'s request rejected`);
        onReject(request.userId);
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
      setLoadingUserId(null);
    }
  };

  const handleApproveAll = async () => {
    setLoadingUserId("all");
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/waiting-room/admit-all`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        }
      );

      if (response.ok) {
        alertToast.success(`All ${requests.length} requests approved`);
        requests.forEach((r) => onApprove(r.userId));
      } else {
        try {
          const data = await response.json();
          alertToast.error(data.error || "Failed to approve all");
        } catch {
          alertToast.error("Failed to approve all");
        }
      }
    } catch (error) {
      console.error("Error approving all:", error);
      alertToast.error("Failed to approve all");
    } finally {
      setLoadingUserId(null);
    }
  };

  if (requests.length === 0) return null;

  // Single request - show simple card
  if (requests.length === 1) {
    const request = requests[0]!;
    return (
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.95 }}
        className="fixed bottom-4 right-4 z-50"
      >
        <div className="bg-sidebar flex w-80 flex-col gap-3 rounded-xl border shadow-2xl p-4">
          <div className="flex items-start gap-3">
            <UserProfile
              name={request.userName}
              url={undefined}
              size="sm"
              className="border-2 border-primary/20 flex-shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-primary uppercase tracking-wide">
                Join Request
              </p>
              <p className="text-sm font-semibold text-foreground truncate">
                {request.userName}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {request.userEmail}
              </p>
            </div>
            <button
              onClick={() => onDismiss(request.userId)}
              className="flex-shrink-0 rounded-full p-1.5 hover:bg-muted transition-colors text-muted-foreground"
            >
              <FiX className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => handleApprove(request)}
              disabled={loadingUserId === request.userId}
              className="flex-1 h-9"
            >
              <FiCheck className="mr-1.5 h-3.5 w-3.5" />
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleReject(request)}
              disabled={loadingUserId === request.userId}
              className="flex-1 h-9"
            >
              <FiX className="mr-1.5 h-3.5 w-3.5" />
              Reject
            </Button>
          </div>
        </div>
      </motion.div>
    );
  }

  // Multiple requests - show stacked view
  return (
    <div ref={containerRef} className="fixed bottom-4 right-4 z-50">
      <AnimatePresence mode="wait">
        {!expanded ? (
          // Collapsed stacked view
          <motion.div
            key="collapsed"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="relative cursor-pointer"
            onClick={() => setExpanded(true)}
          >
            {/* Stacked cards effect */}
            <div className="relative w-80">
              {visibleRequests.map((request, index) => {
                const reverseIndex = visibleRequests.length - 1 - index;
                const offset = reverseIndex * 8;
                const scale = 1 - reverseIndex * 0.03;
                const opacity = 1 - reverseIndex * 0.15;

                return (
                  <motion.div
                    key={request.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{
                      opacity,
                      y: -offset,
                      scale,
                      zIndex: index,
                    }}
                    transition={{ duration: 0.2, delay: index * 0.05 }}
                    className={cn(
                      "bg-sidebar rounded-xl border shadow-lg absolute bottom-0 left-0 right-0",
                      index === visibleRequests.length - 1 ? "relative" : ""
                    )}
                    style={{
                      transformOrigin: "bottom center",
                    }}
                  >
                    <div className="p-4">
                      <div className="flex items-center gap-3">
                        <UserProfile
                          name={request.userName}
                          url={undefined}
                          size="sm"
                          className="border-2 border-primary/20 flex-shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-primary uppercase tracking-wide">
                            Join Request
                          </p>
                          <p className="text-sm font-semibold text-foreground truncate">
                            {request.userName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <FiUsers className="h-4 w-4" />
                          <span className="text-sm font-medium">{requests.length}</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Click to expand hint */}
            <div className="absolute -bottom-6 left-0 right-0 text-center">
              <span className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                <FiChevronUp className="h-3 w-3" />
                Click to expand {requests.length} requests
              </span>
            </div>
          </motion.div>
        ) : (
          // Expanded list view
          <motion.div
            key="expanded"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-80"
          >
            <div className="bg-sidebar rounded-xl border shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between p-3 border-b bg-muted/30">
                <div className="flex items-center gap-2">
                  <FiUsers className="h-4 w-4 text-primary" />
                  <span className="text-sm font-semibold">
                    {requests.length} Join Request{requests.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleApproveAll}
                    disabled={loadingUserId === "all"}
                    className="h-7 text-xs px-2"
                  >
                    <FiCheck className="mr-1 h-3 w-3" />
                    Approve All
                  </Button>
                  <button
                    onClick={() => setExpanded(false)}
                    className="rounded-full p-1 hover:bg-muted transition-colors text-muted-foreground"
                  >
                    <FiChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable request list */}
              <div className="max-h-72 overflow-y-auto">
                {requests.map((request, index) => (
                  <motion.div
                    key={request.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={cn(
                      "p-3 flex items-center gap-3",
                      index !== requests.length - 1 && "border-b"
                    )}
                  >
                    <UserProfile
                      name={request.userName}
                      url={undefined}
                      size="sm"
                      className="border flex-shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {request.userName}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {request.userEmail}
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => handleApprove(request)}
                        disabled={loadingUserId === request.userId}
                        className="rounded-full p-1.5 bg-primary/10 hover:bg-primary/20 text-primary transition-colors disabled:opacity-50"
                        title="Approve"
                      >
                        <FiCheck className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleReject(request)}
                        disabled={loadingUserId === request.userId}
                        className="rounded-full p-1.5 bg-destructive/10 hover:bg-destructive/20 text-destructive transition-colors disabled:opacity-50"
                        title="Reject"
                      >
                        <FiX className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
