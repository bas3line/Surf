"use client";

import { useSession } from "@/components/providers/session";
import { useModal } from "@/hooks/use-modal";
import { CALLS_QUERY } from "@/lib/QUERIES";
import type { Call } from "@/lib/types";
import { formatCallDuration } from "@/lib/utils";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { cn } from "@surf/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  Clock,
  Loader2,
  MonitorPlay,
  PhoneCall,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users2,
  Video,
  X,
} from "lucide-react";
import { motion as m, AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export default function CallPage() {
  const { onOpen } = useModal();
  const session = useSession();
  const router = useRouter();
  const [meetingInput, setMeetingInput] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  const handleJoinMeeting = () => {
    if (!meetingInput.trim()) return;

    setIsJoining(true);

    // Extract call ID from link or use as code
    let callId = meetingInput.trim();

    try {
      const url = new URL(callId.startsWith("http") ? callId : `https://${callId}`);
      const pathParts = url.pathname.split("/").filter(Boolean);
      callId = pathParts.pop() || callId;
    } catch {
      // Not a URL, use as-is
    }

    router.push(`/app/call/${callId}`);
  };

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Calls</h1>
            <p className="text-xs text-muted-foreground">Connect with your team</p>
          </div>
          <Button
            onClick={() => onOpen("start-call")}
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
          {/* Quick Join Section */}
          <section>
            <div className="rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <h2 className="text-base font-medium text-foreground mb-1">Join a meeting</h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Enter a meeting link or code to join instantly
                  </p>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        value={meetingInput}
                        onChange={(e) => setMeetingInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleJoinMeeting()}
                        placeholder="Enter link or meeting code..."
                        className="h-11 rounded-xl border-border bg-background pr-10 text-sm placeholder:text-muted-foreground"
                      />
                      {meetingInput && (
                        <button
                          onClick={() => setMeetingInput("")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <Button
                      onClick={handleJoinMeeting}
                      disabled={!meetingInput.trim() || isJoining}
                      className="h-11 gap-2 rounded-xl bg-foreground px-5 text-sm font-medium text-background hover:bg-foreground/90 disabled:opacity-50"
                    >
                      {isJoining ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          Join
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <div className="hidden sm:block w-px bg-border" />
                <div className="flex sm:flex-col items-center justify-center gap-3 sm:px-4">
                  <button
                    onClick={() => onOpen("start-call")}
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                  >
                    <MonitorPlay className="h-4 w-4" />
                    <span>Start instant</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Recent Calls Section */}
          <RecentCallsSection />
        </div>
      </main>
    </div>
  );
}

function RecentCallsSection() {
  const { onOpen } = useModal();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: calls, isLoading, isError } = useQuery({
    queryKey: ["calls"],
    queryFn: () => CALLS_QUERY.getCalls(),
  });

  const filteredCalls = useMemo(() => {
    if (!calls) return [];
    if (!searchQuery.trim()) return calls;

    const query = searchQuery.toLowerCase();
    return calls.filter((call) => {
      const searchable = [
        call.name,
        ...call.participants.map((p) => p.name),
        ...call.participants.map((p) => p.email),
      ];
      return searchable.some((s) => s?.toLowerCase().includes(query));
    });
  }, [calls, searchQuery]);

  const handleDelete = async (callId: string) => {
    setDeletingId(callId);
    try {
      await CALLS_QUERY.hideCall(callId);
      queryClient.invalidateQueries({ queryKey: ["calls"] });
    } catch (error) {
      console.error("Failed to delete:", error);
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading) {
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium text-foreground">Recent calls</h2>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-muted/30" />
          ))}
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <section className="rounded-xl border border-border bg-muted/20 p-6 text-center">
        <p className="text-sm text-muted-foreground">Failed to load call history</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-2 text-xs text-foreground underline hover:no-underline"
        >
          Try again
        </button>
      </section>
    );
  }

  const hasNoCalls = !calls || calls.length === 0;

  if (hasNoCalls) {
    return (
      <section className="rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-8 sm:p-10 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
          <PhoneCall className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="text-base font-medium text-foreground mb-1">No calls yet</h3>
        <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
          Your call history will show up here once you start making calls
        </p>
        <Button
          onClick={() => onOpen("start-call")}
          variant="outline"
          className="h-9 gap-2 rounded-lg border-border"
        >
          <Sparkles className="h-4 w-4" />
          Start your first call
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-base font-medium text-foreground">Recent calls</h2>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search calls..."
            className="h-9 rounded-xl border-border bg-muted/20 pl-9 text-sm placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {filteredCalls.length === 0 ? (
        <div className="rounded-xl border border-border bg-muted/20 p-8 text-center">
          <p className="text-sm text-muted-foreground">No calls match your search</p>
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence mode="popLayout">
            {filteredCalls.map((call, index) => (
              <m.div
                key={call.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: index * 0.03 }}
              >
                <CallCard
                  call={call}
                  onDelete={() => handleDelete(call.id)}
                  isDeleting={deletingId === call.id}
                  onViewParticipants={() => {
                    onOpen("view-participants", {
                      participants: call.participants.map((p) => ({
                        id: p.id,
                        name: p.name,
                        email: p.email,
                        image: p.image ?? undefined,
                        joinedAt: p.joinedAt ?? undefined,
                        leftAt: p.leftAt ?? undefined,
                      })),
                      callInfo: { id: call.id, name: call.name },
                    });
                  }}
                />
              </m.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

interface CallCardProps {
  call: Call;
  onDelete: () => void;
  isDeleting: boolean;
  onViewParticipants: () => void;
}

function CallCard({ call, onDelete, isDeleting, onViewParticipants }: CallCardProps) {
  const participantCount = call.participants.length;
  const displayParticipants = call.participants.slice(0, 3);
  const remainingCount = participantCount - 3;

  const timeAgo = call.joinedAt
    ? formatDistanceToNow(new Date(call.joinedAt), { addSuffix: true })
    : "";

  const duration = formatCallDuration(call.joinedAt, call.leftAt);

  return (
    <div className="group flex items-center gap-4 rounded-xl border border-border bg-muted/20 p-4 transition-all hover:border-border/80 hover:bg-muted/40">
      {/* Indicator */}
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-muted">
        <Video className="h-5 w-5 text-muted-foreground" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-medium text-foreground truncate">
          {call.name || "Untitled Call"}
        </h3>
        <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {timeAgo}
          </span>
          {duration && duration !== "0s" && (
            <span>{duration}</span>
          )}
        </div>
      </div>

      {/* Participants */}
      <button
        onClick={onViewParticipants}
        className="hidden sm:flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <div className="flex -space-x-1.5">
          {displayParticipants.map((p, i) => (
            <div
              key={p.id || i}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium uppercase text-muted-foreground"
              title={p.name}
            >
              {p.image ? (
                <img src={p.image} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                p.name?.charAt(0) || "?"
              )}
            </div>
          ))}
          {remainingCount > 0 && (
            <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium text-muted-foreground">
              +{remainingCount}
            </div>
          )}
        </div>
        <span>{participantCount}</span>
      </button>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          onClick={onViewParticipants}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:hidden"
        >
          <Users2 className="h-4 w-4" />
        </button>
        <button
          onClick={onDelete}
          disabled={isDeleting}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          {isDeleting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}
