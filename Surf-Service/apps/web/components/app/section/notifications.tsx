"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@surf/ui/components/button";
import { Icons } from "@surf/ui/components/icons";
import { UserProfile } from "@surf/ui/components/use-profile";
import {
  Bell,
  UserPlus,
  Clock,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { useSession } from "@/components/providers/session";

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

const Notifications = () => {
  const session = useSession();
  const user = session?.user;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchNotifications = async () => {
      setLoading(true);
      setError(null);
      try {
        const [notificationsRes, contactRequestsRes] = await Promise.all([
          fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/notifications`, {
            credentials: "include",
          }),
          fetch(
            `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts/requests`,
            {
              credentials: "include",
            }
          ),
        ]);

        if (!notificationsRes.ok)
          throw new Error("Failed to load notifications");
        if (!contactRequestsRes.ok)
          throw new Error("Failed to load contact requests");

        const [notificationsData, contactRequestsData] = await Promise.all([
          notificationsRes.json(),
          contactRequestsRes.json(),
        ]);

        const contactNotifications = (contactRequestsData.requests || []).map(
          (req: any) => ({
            id: req.id,
            type: "contact" as const,
            message: `${req.senderName || req.senderEmail} wants to connect`,
            callId: null,
            contactRequestId: req.id,
            contactRequestStatus: "pending",
            senderName: req.senderName,
            senderEmail: req.senderEmail,
            senderProfilePictureUrl: req.profilePictureUrl || null,
            createdAt: new Date().toISOString(),
          })
        );

        const allNotifications = [
          ...contactNotifications,
          ...(notificationsData.notifications || []).map((n: any) => ({
            ...n,
            type: n.type || "call",
            inviterProfilePictureUrl: n.inviterProfilePictureUrl || null,
          })),
        ];

        // Sort by creation date, newest first
        allNotifications.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        setNotifications(allNotifications);
      } catch (err: any) {
        setError(err.message || "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    if (user?.id) {
      fetchNotifications();
    }
  }, [user?.id]);

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return "now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h`;
    if (diffInSeconds < 2592000)
      return `${Math.floor(diffInSeconds / 86400)}d`;
    return date.toLocaleDateString();
  };

  const getTypeIcon = (notification: Notification) => {
    if (notification.type === "contact") {
      return <UserPlus className="h-3.5 w-3.5 text-blue-500" />;
    }
    if (notification.type === "schedule") {
      return <Clock className="h-3.5 w-3.5 text-purple-500" />;
    }
    return <Icons.phoneIcon className="h-3.5 w-3.5 text-orange-500" />;
  };

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Loader2 className="text-white/40 h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
        <Bell className="text-white/40 h-6 w-6" />
        <p className="text-white/40 text-xs">Failed to load</p>
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
        <div className="rounded-full p-3 bg-white/[0.02] border border-white/10">
          <Bell className="text-white/40 h-5 w-5" />
        </div>
        <p className="text-white/40 text-xs">No notifications yet</p>
      </div>
    );
  }

  // Show only the first 5 notifications in the sidebar
  const displayedNotifications = notifications.slice(0, 5);
  const hasMore = notifications.length > 5;

  return (
    <div className="flex flex-col gap-2">
      {displayedNotifications.map((notification) => {
        const isContact = notification.type === "contact";
        const displayName = isContact
          ? notification.senderName || notification.senderEmail
          : notification.inviterName || notification.inviterEmail;
        const profileUrl = isContact
          ? notification.senderProfilePictureUrl
          : notification.inviterProfilePictureUrl;

        return (
          <div
            key={notification.id}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 transition-all hover:bg-white/[0.05] hover:border-white/20"
            onClick={() => router.push("/app/notifications")}
          >
            <UserProfile
              name={displayName || "User"}
              url={profileUrl}
              size="sm"
              className="flex-shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {getTypeIcon(notification)}
                <span className="truncate text-xs font-medium text-white">
                  {displayName || "Someone"}
                </span>
                <span className="text-white/40 ml-auto flex-shrink-0 text-[10px]">
                  {formatTimeAgo(notification.createdAt)}
                </span>
              </div>
              <p className="text-white/50 mt-0.5 line-clamp-2 text-xs">
                {notification.message}
              </p>
            </div>
          </div>
        );
      })}

      {hasMore && (
        <Button
          variant="ghost"
          size="sm"
          className="text-white/40 hover:text-white hover:bg-white/5 mt-1 w-full text-xs rounded-lg"
          onClick={() => router.push("/app/notifications")}
        >
          View all {notifications.length} notifications
          <ArrowRight className="ml-1 h-3 w-3" />
        </Button>
      )}
    </div>
  );
};

export default Notifications;
