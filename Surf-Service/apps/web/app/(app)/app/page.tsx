"use client";

import { useSession } from "@/components/providers/session";
import { useModal } from "@/hooks/use-modal";
import { CALLS_QUERY, SCHEDULE_QUERY } from "@/lib/QUERIES";
import { Icons } from "@surf/ui/components/icons";
import { AnimatedStatsCard } from "@surf/ui/components/animated-stats-card";
import { AnimatedUpcomingCard } from "@surf/ui/components/animated-upcoming-card";
import { AnimatedRecentActivity } from "@surf/ui/components/animated-recent-activity";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Calendar, Video } from "lucide-react";
import Link from "next/link";
import { GlobalSearchTrigger } from "@/components/app/global-search";
import { AIInput } from "@/components/ui/ai-input";
import { CalendarOverview } from "@/components/app/calendar-overview";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const session = useSession();
  const { onOpen } = useModal();
  const router = useRouter();

  const { data: calls, isLoading: callsLoading } = useQuery({
    queryKey: ["calls"],
    queryFn: () => CALLS_QUERY.getCalls(),
  });

  const { data: schedules, isLoading: schedulesLoading } = useQuery({
    queryKey: ["schedules"],
    queryFn: () => SCHEDULE_QUERY.getSchedules(),
  });

  const upcomingMeetings = schedules?.schedules?.slice(0, 4) || [];

  // Transform calls to activity items
  const recentActivities = (calls || []).slice(0, 5).map((call: any) => ({
    id: call.id,
    type: "call" as const,
    title: call.name || "Video Call",
    subtitle: `${call.participants?.length || 0} participants`,
    timestamp: call.createdAt || new Date().toISOString(),
    metadata: {
      participants: call.participants?.length || 0,
    },
  }));

  // Calculate metrics
  const totalCalls = calls?.length || 0;
  const totalScheduled = schedules?.schedules?.length || 0;

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  const firstName = session?.user?.name?.split(" ")[0] || "there";

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-xs text-muted-foreground">
              {format(new Date(), "EEE, MMM d")}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <GlobalSearchTrigger />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden p-4">
        <div className="mx-auto max-w-7xl h-full flex flex-col gap-4">
          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpen("start-call")}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background hover:bg-muted/50 transition-colors"
            >
              <Video className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-foreground">New Call</span>
            </button>
            <Link
              href="/app/schedule"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background hover:bg-muted/50 transition-colors"
            >
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-foreground">Schedule</span>
            </Link>
            <Link
              href="/app/recordings"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background hover:bg-muted/50 transition-colors"
            >
              <Icons.recordingsIcon className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-foreground">Recordings</span>
            </Link>
            <Link
              href="/app/contacts"
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background hover:bg-muted/50 transition-colors"
            >
              <Icons.contactsIcon className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-foreground">Contacts</span>
            </Link>
          </div>

          {/* Main Content */}
          <div className="flex-1 grid gap-4 lg:grid-cols-3 min-h-0 overflow-auto auto-rows-min">
            {/* Stats Card - spans 2 rows */}
            <div className="lg:row-span-2 h-full">
              <AnimatedStatsCard
                primaryLabel="Completed"
                secondaryLabel="Scheduled"
                primaryValue={totalCalls}
                secondaryValue={totalScheduled}
                primarySubtext="calls made"
                secondarySubtext="upcoming"
                totalLabel="MEETINGS"
                primaryColor="#5A8CEF"
                secondaryColor="#4B7A63"
                onMoreDetails={() => router.push("/app/analytics")}
                moreDetailsText="View Analytics"
              />
            </div>

            {/* Upcoming Meetings */}
            <AnimatedUpcomingCard
              meetings={upcomingMeetings.map((meeting: any) => ({
                id: meeting.id,
                title: meeting.title,
                scheduledAt: meeting.scheduledAt,
                participants: meeting.participants?.length,
                isRecurring: meeting.recurrence !== null,
              }))}
              title="Upcoming"
              isLoading={schedulesLoading}
              accentColor="#5A8CEF"
              onViewAll={() => router.push("/app/schedule")}
              onJoinMeeting={(id) => router.push(`/call/${id}`)}
            />

            {/* Recent Calls */}
            <AnimatedRecentActivity
              activities={recentActivities}
              title="Recent Calls"
              isLoading={callsLoading}
              onViewAll={() => router.push("/app/call")}
              onActivityClick={(activity) => router.push(`/call/${activity.id}`)}
            />

            {/* Calendar Overview - below Upcoming & Recent, spans 2 columns */}
            <div className="lg:col-span-2">
              <CalendarOverview />
            </div>
          </div>

          {/* AI Input */}
          <AIInput
            placeholder="Ask me anything..."
            onSubmit={(value) => console.log("Submitted:", value)}
          />
        </div>
      </main>
    </div>
  );
}
