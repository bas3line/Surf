"use client";

import { useSession } from "@/components/providers/session";
import { Input } from "@surf/ui/components/input";
import { cn } from "@surf/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Loader2,
  Phone,
  Search,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { motion as m, AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

interface Notification {
  id: string;
  message: string;
  callId: string | null;
  callName?: string | null;
  invitationId?: string | null;
  invitationStatus?: string | null;
  inviterName?: string | null;
  inviterEmail?: string | null;
  inviterProfilePictureUrl?: string | null;
  createdAt: string;
  type?: "call" | "contact" | "schedule";
  contactRequestId?: string;
  contactRequestStatus?: "pending" | "accepted" | "rejected";
  senderName?: string;
  senderEmail?: string;
  senderProfilePictureUrl?: string | null;
}

type FilterType = "all" | "calls" | "contacts" | "schedules";

const FILTERS: { key: FilterType; label: string; icon: typeof Bell }[] = [
  { key: "all", label: "All", icon: Bell },
  { key: "calls", label: "Calls", icon: Phone },
  { key: "contacts", label: "Contacts", icon: Users },
  { key: "schedules", label: "Schedule", icon: Calendar },
];

export default function NotificationsPage() {
  const session = useSession();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    const fetchNotifications = async () => {
      setLoading(true);
      setError(null);
      try {
        const [notificationsRes, contactRequestsRes] = await Promise.all([
          fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/notifications`, {
            credentials: "include",
          }),
          fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts/requests`, {
            credentials: "include",
          }),
        ]);

        if (!notificationsRes.ok) throw new Error("Failed to load notifications");
        if (!contactRequestsRes.ok) throw new Error("Failed to load contact requests");

        const [notificationsData, contactRequestsData] = await Promise.all([
          notificationsRes.json(),
          contactRequestsRes.json(),
        ]);

        const contactNotifications = (contactRequestsData.requests || []).map(
          (req: any) => ({
            id: req.id,
            type: "contact" as const,
            message: `${req.senderName || req.senderEmail} wants to connect with you`,
            callId: null,
            contactRequestId: req.id,
            contactRequestStatus: "pending",
            senderName: req.senderName,
            senderEmail: req.senderEmail,
            senderProfilePictureUrl: req.profilePictureUrl || null,
            createdAt: new Date().toISOString(),
          })
        );

        setNotifications([
          ...contactNotifications,
          ...(notificationsData.notifications || []).map((n: any) => ({
            ...n,
            type: n.type || "call",
            inviterProfilePictureUrl: n.inviterProfilePictureUrl || null,
          })),
        ]);
      } catch (err: any) {
        setError(err.message || "Unknown error");
      } finally {
        setLoading(false);
      }
    };
    fetchNotifications();
  }, [session?.user?.id]);

  const filteredNotifications = useMemo(() => {
    if (!notifications) return [];

    let filtered = [...notifications];

    if (activeFilter === "calls") {
      filtered = filtered.filter((n) => n.type === "call" && n.invitationId);
    } else if (activeFilter === "contacts") {
      filtered = filtered.filter((n) => n.type === "contact");
    } else if (activeFilter === "schedules") {
      filtered = filtered.filter((n) => n.type === "schedule");
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((n) => {
        const searchable = [
          n.message,
          n.inviterName,
          n.inviterEmail,
          n.senderName,
          n.senderEmail,
          n.callName,
        ];
        return searchable.some((s) => s?.toLowerCase().includes(query));
      });
    }

    return filtered;
  }, [notifications, searchQuery, activeFilter]);

  const handleAccept = async (invitationId?: string, callId?: string | null) => {
    if (!invitationId || !callId) return;
    setActionLoading(invitationId);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/invitations/${invitationId}/accept`,
        { method: "PATCH", credentials: "include" }
      );
      const data = await res.json();
      if (res.ok && data.callId) {
        router.push(`/app/call/${data.callId}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (invitationId?: string) => {
    if (!invitationId) return;
    setActionLoading(invitationId);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/invitations/${invitationId}/reject`,
        { method: "PATCH", credentials: "include" }
      );
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.invitationId !== invitationId));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleContactAction = async (requestId: string, action: "accept" | "reject") => {
    if (!requestId) return;
    setActionLoading(requestId);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts/requests/${requestId}/${action}`,
        { method: "PATCH", credentials: "include" }
      );
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.contactRequestId !== requestId));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const pendingCount = notifications.filter(
    (n) =>
      (n.type === "contact" && n.contactRequestStatus === "pending") ||
      (n.type === "call" && n.invitationStatus === "pending")
  ).length;

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Notifications</h1>
          <p className="text-xs text-muted-foreground">
            {pendingCount > 0
              ? `${pendingCount} pending action${pendingCount !== 1 ? "s" : ""}`
              : "You're all caught up"}
          </p>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
          {/* Filters & Search */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {/* Filter Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-border bg-muted/20 p-1">
              {FILTERS.map((filter) => {
                const Icon = filter.icon;
                const isActive = activeFilter === filter.key;
                return (
                  <button
                    key={filter.key}
                    onClick={() => setActiveFilter(filter.key)}
                    className={cn(
                      "relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground/80"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{filter.label}</span>
                    {isActive && (
                      <m.div
                        layoutId="active-filter"
                        className="absolute inset-0 -z-10 rounded-lg bg-background border border-border"
                        transition={{ type: "spring", stiffness: 500, damping: 35 }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="h-9 rounded-xl border-border bg-muted/20 pl-9 pr-9 text-sm placeholder:text-muted-foreground"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">Loading notifications...</p>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="rounded-xl border border-border bg-muted/20 p-6 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <button
                onClick={() => window.location.reload()}
                className="mt-2 text-xs text-foreground underline hover:no-underline"
              >
                Try again
              </button>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && notifications.length === 0 && (
            <EmptyState type="no-notifications" />
          )}

          {/* No Results */}
          {!loading && !error && notifications.length > 0 && filteredNotifications.length === 0 && (
            <EmptyState type="no-results" onClear={() => setSearchQuery("")} />
          )}

          {/* Notifications List */}
          {!loading && !error && filteredNotifications.length > 0 && (
            <div className="space-y-2">
              <AnimatePresence mode="popLayout">
                {filteredNotifications.map((notification, index) => (
                  <m.div
                    key={notification.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: index * 0.02 }}
                  >
                    <NotificationCard
                      notification={notification}
                      onAccept={handleAccept}
                      onReject={handleReject}
                      onContactAction={handleContactAction}
                      isLoading={
                        actionLoading === notification.id ||
                        actionLoading === notification.invitationId ||
                        actionLoading === notification.contactRequestId
                      }
                      onJoinCall={() =>
                        notification.callId && router.push(`/app/call/${notification.callId}`)
                      }
                    />
                  </m.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

interface NotificationCardProps {
  notification: Notification;
  onAccept: (invitationId?: string, callId?: string | null) => void;
  onReject: (invitationId?: string) => void;
  onContactAction: (requestId: string, action: "accept" | "reject") => void;
  isLoading: boolean;
  onJoinCall: () => void;
}

function NotificationCard({
  notification,
  onAccept,
  onReject,
  onContactAction,
  isLoading,
  onJoinCall,
}: NotificationCardProps) {
  const isContact = notification.type === "contact";
  const isSchedule = notification.type === "schedule";
  const isCall = notification.type === "call";

  const senderName = isContact ? notification.senderName : notification.inviterName;
  const senderEmail = isContact ? notification.senderEmail : notification.inviterEmail;
  const profileUrl = isContact
    ? notification.senderProfilePictureUrl
    : notification.inviterProfilePictureUrl;
  const displayName = senderName || senderEmail || "Someone";
  const initials = displayName.charAt(0).toUpperCase();

  const timeAgo = notification.createdAt
    ? formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })
    : "";

  const isPending =
    (isContact && notification.contactRequestStatus === "pending") ||
    (isCall && notification.invitationStatus === "pending");

  const getIcon = () => {
    if (isContact) return <UserPlus className="h-4 w-4" />;
    if (isSchedule) return <Calendar className="h-4 w-4" />;
    return <Video className="h-4 w-4" />;
  };

  return (
    <div className="group flex items-start gap-4 rounded-xl border border-border bg-muted/20 p-4 transition-all hover:border-border/80 hover:bg-muted/40">
      {/* Avatar */}
      <div className="relative flex-shrink-0">
        {profileUrl ? (
          <img
            src={profileUrl}
            alt=""
            className="h-10 w-10 rounded-full object-cover"
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
            {initials}
          </div>
        )}
        <div className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-muted border border-border text-muted-foreground">
          {getIcon()}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-sm text-foreground">
              <span className="font-medium">{displayName}</span>
              {isContact && " wants to connect with you"}
              {isCall && notification.callName && (
                <>
                  {" invited you to "}
                  <span className="font-medium">{notification.callName}</span>
                </>
              )}
              {isCall && !notification.callName && " invited you to a call"}
              {isSchedule && " scheduled a meeting with you"}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              {timeAgo}
            </p>
          </div>

          {/* Status Badge */}
          {notification.invitationStatus === "accepted" && (
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Joined
            </span>
          )}
          {notification.invitationStatus === "rejected" && (
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Declined
            </span>
          )}
        </div>

        {/* Actions */}
        {isPending && (
          <div className="mt-3 flex items-center gap-2">
            {isContact ? (
              <>
                <button
                  onClick={() => onContactAction(notification.contactRequestId!, "accept")}
                  disabled={isLoading}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </>
                  )}
                </button>
                <button
                  onClick={() => onContactAction(notification.contactRequestId!, "reject")}
                  disabled={isLoading}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  Decline
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() =>
                    onAccept(notification.invitationId ?? undefined, notification.callId)
                  }
                  disabled={isLoading}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Video className="h-3.5 w-3.5" />
                      Join Call
                    </>
                  )}
                </button>
                <button
                  onClick={() => onReject(notification.invitationId ?? undefined)}
                  disabled={isLoading}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  Decline
                </button>
              </>
            )}
          </div>
        )}

        {/* Join button for schedule */}
        {isSchedule && notification.callId && (
          <div className="mt-3">
            <button
              onClick={onJoinCall}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/90"
            >
              <Calendar className="h-3.5 w-3.5" />
              View Meeting
            </button>
          </div>
        )}

        {/* Join button for non-pending calls */}
        {isCall &&
          notification.invitationStatus !== "pending" &&
          notification.invitationStatus !== "rejected" &&
          notification.callId && (
            <div className="mt-3">
              <button
                onClick={onJoinCall}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/90"
              >
                <Video className="h-3.5 w-3.5" />
                Join Meeting
              </button>
            </div>
          )}
      </div>
    </div>
  );
}

function EmptyState({
  type,
  onClear,
}: {
  type: "no-notifications" | "no-results";
  onClear?: () => void;
}) {
  if (type === "no-results") {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-muted/20 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
          <Search className="h-5 w-5 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-base font-medium text-foreground">No results found</h3>
        <p className="mt-1 text-sm text-muted-foreground">Try adjusting your search or filters</p>
        {onClear && (
          <button
            onClick={onClear}
            className="mt-4 text-sm text-foreground underline hover:no-underline"
          >
            Clear search
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-muted/20 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
        <BellOff className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="mt-4 text-lg font-medium text-foreground">All caught up!</h3>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        You don't have any notifications right now. We'll let you know when something needs your
        attention.
      </p>
    </div>
  );
}
