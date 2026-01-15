"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ANALYTICS_QUERY,
  type TimeRange,
  type AnalyticsDashboard,
} from "@/lib/QUERIES";
import { Avatar, AvatarFallback, AvatarImage } from "@surf/ui/components/avatar";
import {
  Clock,
  Users,
  Video,
  MessageSquare,
  BarChart2,
  Mic,
  PenTool,
  Calendar,
  TrendingUp,
  ChevronDown,
  Play,
  Zap,
} from "lucide-react";
import { cn } from "@surf/ui/lib/utils";

function formatDuration(ms: number): string {
  if (ms <= 0) return "0s";
  
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 && minutes < 5 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  trend,
  color = "default",
}: {
  title: string;
  value: string | number;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  trend?: { value: number; isPositive: boolean };
  color?: "default" | "blue" | "green" | "purple" | "orange";
}) {
  const colorClasses = {
    default: "bg-muted text-muted-foreground",
    blue: "bg-blue-500/10 text-blue-500",
    green: "bg-emerald-500/10 text-emerald-500",
    purple: "bg-purple-500/10 text-purple-500",
    orange: "bg-orange-500/10 text-orange-500",
  };

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border/50 bg-gradient-to-br from-card to-card/50 p-5 transition-all hover:border-border hover:shadow-lg">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            {title}
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-4xl font-semibold tracking-tight text-foreground">{value}</p>
            {trend && (
              <span className={cn(
                "text-xs font-medium",
                trend.isPositive ? "text-emerald-500" : "text-red-500"
              )}>
                {trend.isPositive ? "+" : ""}{trend.value}%
              </span>
            )}
          </div>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        <div className={cn("rounded-xl p-3", colorClasses[color])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function EngagementCard({
  icon: Icon,
  label,
  value,
  color,
  total,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  color: string;
  total?: number;
}) {
  const colorClasses: Record<string, { bg: string; text: string; bar: string }> = {
    blue: { bg: "bg-blue-500/10", text: "text-blue-500", bar: "bg-blue-500" },
    purple: { bg: "bg-purple-500/10", text: "text-purple-500", bar: "bg-purple-500" },
    red: { bg: "bg-red-500/10", text: "text-red-500", bar: "bg-red-500" },
    green: { bg: "bg-emerald-500/10", text: "text-emerald-500", bar: "bg-emerald-500" },
  };

  const percentage = total && total > 0 ? Math.round((value / total) * 100) : 0;
  const colors = (colorClasses[color] || colorClasses.blue) as { bg: string; text: string; bar: string };

  return (
    <div className="relative overflow-hidden rounded-xl border border-border/50 bg-card p-4 transition-all hover:border-border hover:shadow-md">
      <div className="flex items-center gap-3">
        <div className={cn("rounded-lg p-2.5", colors.bg)}>
          <Icon className={cn("h-4 w-4", colors.text)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-muted-foreground truncate">{label}</p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-semibold text-foreground">{value}</p>
            {total !== undefined && total > 0 && (
              <span className="text-xs text-muted-foreground">/ {total}</span>
            )}
          </div>
        </div>
      </div>
      {total !== undefined && total > 0 && (
        <div className="mt-3 h-1 w-full rounded-full bg-muted overflow-hidden">
          <div 
            className={cn("h-full rounded-full transition-all", colors.bar)}
            style={{ width: `${percentage}%` }}
          />
        </div>
      )}
    </div>
  );
}

function TimeDistributionChart({
  data,
}: {
  data: { hour: number; count: number; duration: number }[];
}) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const hasData = data.some(d => d.count > 0);

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-center">
        <div className="rounded-full bg-muted/50 p-4 mb-3">
          <Clock className="h-6 w-6 text-muted-foreground/50" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">No meeting data yet</p>
        <p className="text-xs text-muted-foreground/70 mt-1">Start scheduling meetings to see patterns</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between h-32 gap-0.5 px-1">
        {data.map((item) => (
          <div
            key={item.hour}
            className="group/bar flex-1 flex flex-col items-center"
          >
            <div className="relative w-full">
              <div
                className="w-full bg-gradient-to-t from-primary/60 to-primary/30 rounded-t-sm transition-all group-hover/bar:from-primary/80 group-hover/bar:to-primary/50"
                style={{
                  height: `${Math.max((item.count / maxCount) * 100, item.count > 0 ? 8 : 2)}%`,
                  minHeight: item.count > 0 ? "8px" : "2px",
                }}
              />
              {/* Tooltip on hover */}
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover/bar:opacity-100 transition-opacity pointer-events-none z-10">
                <div className="bg-popover border border-border rounded-md px-2 py-1 text-xs shadow-lg whitespace-nowrap">
                  {item.count} at {item.hour}:00
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground px-1">
        <span>12am</span>
        <span>6am</span>
        <span>12pm</span>
        <span>6pm</span>
        <span>11pm</span>
      </div>
    </div>
  );
}

function DailyChart({
  data,
}: {
  data: { date: string; meetings: number; participants: number; duration: number }[];
}) {
  const displayData = data.slice(-14);
  const maxMeetings = Math.max(...displayData.map((d) => d.meetings), 1);
  const firstItem = displayData[0];
  const lastItem = displayData[displayData.length - 1];
  const hasData = displayData.some(d => d.meetings > 0);
  const totalMeetings = displayData.reduce((sum, d) => sum + d.meetings, 0);

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-center">
        <div className="rounded-full bg-muted/50 p-4 mb-3">
          <BarChart2 className="h-6 w-6 text-muted-foreground/50" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">No recent activity</p>
        <p className="text-xs text-muted-foreground/70 mt-1">Meetings will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-muted-foreground">Last 14 days</span>
        <span className="text-xs font-medium text-foreground">{totalMeetings} meetings</span>
      </div>
      <div className="flex items-end justify-between h-24 gap-1 px-1">
        {displayData.map((item, idx) => (
          <div
            key={item.date}
            className="group/bar flex-1 flex flex-col items-center"
          >
            <div className="relative w-full">
              <div
                className={cn(
                  "w-full rounded-t-sm transition-all",
                  item.meetings > 0 
                    ? "bg-gradient-to-t from-emerald-500/60 to-emerald-500/30 group-hover/bar:from-emerald-500/80 group-hover/bar:to-emerald-500/50"
                    : "bg-muted/30"
                )}
                style={{
                  height: `${Math.max((item.meetings / maxMeetings) * 100, 4)}%`,
                  minHeight: "4px",
                }}
              />
              {/* Tooltip */}
              <div className="absolute -top-10 left-1/2 -translate-x-1/2 opacity-0 group-hover/bar:opacity-100 transition-opacity pointer-events-none z-10">
                <div className="bg-popover border border-border rounded-md px-2 py-1 text-xs shadow-lg whitespace-nowrap">
                  <div className="font-medium">{formatDate(item.date)}</div>
                  <div className="text-muted-foreground">{item.meetings} meetings</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground px-1">
        {firstItem && lastItem && (
          <>
            <span>{formatDate(firstItem.date)}</span>
            <span>{formatDate(lastItem.date)}</span>
          </>
        )}
      </div>
    </div>
  );
}

const timeRangeOptions = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
  { value: "all", label: "All Time" },
];

type TabValue = "overview" | "participants" | "meetings";

export function AnalyticsSection() {
  const [timeRange, setTimeRange] = useState<TimeRange>("month");
  const [activeTab, setActiveTab] = useState<TabValue>("overview");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const { data, isLoading, error } = useQuery<AnalyticsDashboard>({
    queryKey: ["analytics-dashboard", timeRange],
    queryFn: () => ANALYTICS_QUERY.getDashboard(timeRange),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded-lg bg-muted" />
            <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
          </div>
          <div className="h-10 w-32 animate-pulse rounded-xl bg-muted" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted/50" />
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-muted/50" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-muted/50" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-border bg-card">
          <BarChart2 className="h-10 w-10 text-muted-foreground/50 mb-3" />
          <p className="text-muted-foreground text-sm">Failed to load analytics</p>
          <p className="text-muted-foreground/50 text-xs mt-1">Please try again later</p>
        </div>
      </div>
    );
  }

  const stats = data?.stats;
  const participants = data?.participants || [];
  const timeDistribution = data?.timeDistribution || [];
  const dailyStats = data?.dailyStats || [];
  const recentMeetings = data?.recentMeetings || [];
  const totalMeetings = stats?.totalMeetings || 0;

  const currentTimeRange = timeRangeOptions.find((t) => t.value === timeRange);

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Analytics Dashboard
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Insights from your meeting activity
          </p>
        </div>

        {/* Custom Dropdown */}
        <div className="relative">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-all hover:bg-accent"
          >
            <Calendar className="h-4 w-4 text-muted-foreground" />
            {currentTimeRange?.label}
            <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", isDropdownOpen && "rotate-180")} />
          </button>
          {isDropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)} />
              <div className="absolute right-0 top-full mt-2 z-50 min-w-[180px] overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
                {timeRangeOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setTimeRange(option.value as TimeRange);
                      setIsDropdownOpen(false);
                    }}
                    className={cn(
                      "w-full px-4 py-2.5 text-left text-sm transition-colors flex items-center gap-2",
                      timeRange === option.value
                        ? "bg-accent text-foreground font-medium"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    )}
                  >
                    {timeRange === option.value && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                    {option.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Meetings"
          value={stats?.totalMeetings || 0}
          description={`${stats?.completedMeetings || 0} completed`}
          icon={Video}
          color="blue"
        />
        <StatCard
          title="Total Duration"
          value={formatDuration(stats?.totalDuration || 0)}
          description={`Avg ${formatDuration(stats?.averageDuration || 0)} per meeting`}
          icon={Clock}
          color="purple"
        />
        <StatCard
          title="Participants"
          value={stats?.totalParticipants || 0}
          description={`Avg ${stats?.averageParticipants?.toFixed(1) || 0} per meeting`}
          icon={Users}
          color="green"
        />
        <StatCard
          title="Recurring"
          value={stats?.recurringMeetings || 0}
          description="Scheduled recurring"
          icon={Calendar}
          color="orange"
        />
      </div>

      {/* Engagement Stats */}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3">Meeting Features</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <EngagementCard
            icon={MessageSquare}
            label="With Chat"
            value={stats?.meetingsWithChat || 0}
            color="blue"
            total={totalMeetings}
          />
          <EngagementCard
            icon={BarChart2}
            label="With Polls"
            value={stats?.meetingsWithPolls || 0}
            color="purple"
            total={totalMeetings}
          />
          <EngagementCard
            icon={Mic}
            label="Recorded"
            value={stats?.meetingsWithRecording || 0}
            color="red"
            total={totalMeetings}
          />
          <EngagementCard
            icon={PenTool}
            label="Whiteboard"
            value={stats?.meetingsWithWhiteboard || 0}
            color="green"
            total={totalMeetings}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card/50 p-1 w-fit">
          {[
            { value: "overview", label: "Activity", icon: TrendingUp },
            { value: "participants", label: "Participants", icon: Users },
            { value: "meetings", label: "Recent", icon: Play },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value as TabValue)}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition-all flex items-center gap-2",
                activeTab === tab.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Time Distribution */}
            <div className="rounded-2xl border border-border/50 bg-card p-6 transition-all hover:shadow-md">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-purple-500/10 p-2.5">
                    <TrendingUp className="h-4 w-4 text-purple-500" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Time Distribution</h3>
                    <p className="text-xs text-muted-foreground">Peak meeting hours</p>
                  </div>
                </div>
              </div>
              <TimeDistributionChart data={timeDistribution} />
            </div>

            {/* Daily Activity */}
            <div className="rounded-2xl border border-border/50 bg-card p-6 transition-all hover:shadow-md">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-emerald-500/10 p-2.5">
                    <BarChart2 className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Daily Activity</h3>
                    <p className="text-xs text-muted-foreground">Meeting frequency</p>
                  </div>
                </div>
              </div>
              <DailyChart data={dailyStats} />
            </div>
          </div>
        )}

        {/* Participants Tab */}
        {activeTab === "participants" && (
          <div className="rounded-2xl border border-border/50 bg-card p-6 transition-all hover:shadow-md">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-500/10 p-2.5">
                  <Users className="h-4 w-4 text-blue-500" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Top Participants</h3>
                  <p className="text-xs text-muted-foreground">People you meet with most often</p>
                </div>
              </div>
              {participants.length > 0 && (
                <span className="text-xs text-muted-foreground">{participants.length} total</span>
              )}
            </div>
            {participants.length > 0 ? (
              <div className="space-y-2">
                {participants.slice(0, 10).map((participant, index) => (
                  <div
                    key={participant.userId}
                    className="flex items-center gap-4 rounded-xl border border-border/50 bg-background/50 p-4 transition-all hover:bg-accent/30"
                  >
                    <div className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold",
                      index === 0 ? "bg-amber-500/20 text-amber-500" :
                      index === 1 ? "bg-zinc-400/20 text-zinc-400" :
                      index === 2 ? "bg-orange-600/20 text-orange-600" :
                      "bg-muted text-muted-foreground"
                    )}>
                      {index + 1}
                    </div>
                    <Avatar className="h-10 w-10 border-2 border-border">
                      <AvatarImage src={participant.userImage || undefined} />
                      <AvatarFallback className="bg-gradient-to-br from-primary/20 to-primary/10 text-sm font-medium">
                        {participant.userName?.charAt(0).toUpperCase() || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {participant.userName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {participant.userEmail}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-foreground">
                        {participant.meetingsAttended}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDuration(participant.totalDuration)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-48 flex-col items-center justify-center text-center">
                <div className="rounded-full bg-muted/50 p-4 mb-3">
                  <Users className="h-8 w-8 text-muted-foreground/50" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">No participants yet</p>
                <p className="text-xs text-muted-foreground/70 mt-1">Invite people to your meetings</p>
              </div>
            )}
          </div>
        )}

        {/* Meetings Tab */}
        {activeTab === "meetings" && (
          <div className="rounded-2xl border border-border/50 bg-card p-6 transition-all hover:shadow-md">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-orange-500/10 p-2.5">
                  <Play className="h-4 w-4 text-orange-500" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Recent Meetings</h3>
                  <p className="text-xs text-muted-foreground">Your latest meeting activity</p>
                </div>
              </div>
              {recentMeetings.length > 0 && (
                <span className="text-xs text-muted-foreground">{recentMeetings.length} shown</span>
              )}
            </div>
            {recentMeetings.length > 0 ? (
              <div className="space-y-3">
                {recentMeetings.map((meeting) => (
                  <div
                    key={meeting.callId}
                    className="flex items-center gap-4 rounded-xl border border-border/50 bg-background/50 p-4 transition-all hover:bg-accent/30 group"
                  >
                    <div className="rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 p-3">
                      <Video className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                        {meeting.callName}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                        <span>{new Date(meeting.createdAt).toLocaleDateString(undefined, { 
                          month: "short", 
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit"
                        })}</span>
                        <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                        <span className="font-medium">{formatDuration(meeting.duration)}</span>
                        <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                        <span>{meeting.participantCount} {meeting.participantCount === 1 ? "person" : "people"}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {meeting.chatMessageCount > 0 && (
                        <div className="flex items-center gap-1 rounded-lg bg-blue-500/10 px-2.5 py-1.5">
                          <MessageSquare className="h-3.5 w-3.5 text-blue-500" />
                          <span className="text-xs font-medium text-blue-500">{meeting.chatMessageCount}</span>
                        </div>
                      )}
                      {meeting.hasRecording && (
                        <div className="rounded-lg bg-red-500/10 p-2" title="Has recording">
                          <Mic className="h-3.5 w-3.5 text-red-500" />
                        </div>
                      )}
                      {meeting.hasWhiteboard && (
                        <div className="rounded-lg bg-emerald-500/10 p-2" title="Used whiteboard">
                          <PenTool className="h-3.5 w-3.5 text-emerald-500" />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-48 flex-col items-center justify-center text-center">
                <div className="rounded-full bg-muted/50 p-4 mb-3">
                  <Video className="h-8 w-8 text-muted-foreground/50" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">No meetings yet</p>
                <p className="text-xs text-muted-foreground/70 mt-1">Your meeting history will appear here</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AnalyticsSection;
