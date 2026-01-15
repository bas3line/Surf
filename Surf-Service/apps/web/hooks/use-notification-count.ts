"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/providers/session";
import { apiClient } from "@/lib/api-client";

export function useNotificationCount() {
  const session = useSession();
  const user = session?.user;
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCount = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      try {
        const [notificationsRes, contactRequestsRes] = await Promise.all([
          apiClient.get("/notifications"),
          apiClient.get("/contacts/requests"),
        ]);

        let totalCount = 0;

        if (notificationsRes.status === 200) {
          const data = notificationsRes.data;
          // Count pending notifications (call invitations that are pending)
          const pendingNotifications = (data.notifications || []).filter(
            (n: any) =>
              n.invitationStatus === "pending" || n.type === "schedule"
          );
          totalCount += pendingNotifications.length;
        }

        if (contactRequestsRes.status === 200) {
          const data = contactRequestsRes.data;
          totalCount += (data.requests || []).length;
        }

        setCount(totalCount);
      } catch (error) {
        console.error("Failed to fetch notification count:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchCount();
    // Removed polling - notifications should be pushed via WebSocket
  }, [user?.id]);

  return { count, loading };
}
