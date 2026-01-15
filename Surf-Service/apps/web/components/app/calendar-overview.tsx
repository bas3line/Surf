"use client";

import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { CALENDAR_QUERY, SCHEDULE_QUERY, type CalendarConnection, type SyncedCalendarEvent } from "@/lib/QUERIES";
import { format, addDays, isSameDay, isToday, startOfDay } from "date-fns";
import { Check, AlertCircle, ArrowRight, Link2, Clock, Users, Video } from "lucide-react";
import Link from "next/link";
import { cn } from "@surf/ui/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@surf/ui/components/avatar";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function MicrosoftIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.4 24H0V12.6h11.4V24z" fill="#00A4EF"/>
      <path d="M24 24H12.6V12.6H24V24z" fill="#FFB900"/>
      <path d="M11.4 11.4H0V0h11.4v11.4z" fill="#F25022"/>
      <path d="M24 11.4H12.6V0H24v11.4z" fill="#7FBA00"/>
    </svg>
  );
}

export function CalendarOverview() {
  // Memoize today to prevent recalculating on every render
  const today = useMemo(() => startOfDay(new Date()), []);

  // Memoize week days array
  const weekDays = useMemo(() =>
    Array.from({ length: 7 }, (_, i) => addDays(today, i - 3)),
    [today]
  );

  const weekStart = weekDays[0] ?? today;
  const weekEnd = weekDays[6] ?? today;

  const [selectedDate, setSelectedDate] = useState<Date>(() => today);

  const { data: connections, isLoading: connectionsLoading } = useQuery<CalendarConnection[]>({
    queryKey: ["calendar-connections"],
    queryFn: CALENDAR_QUERY.getConnections,
  });

  const { data: schedules } = useQuery({
    queryKey: ["schedules"],
    queryFn: () => SCHEDULE_QUERY.getSchedules(),
  });

  const { data: syncedEvents } = useQuery<SyncedCalendarEvent[]>({
    queryKey: ["calendar-events", format(weekStart, "yyyy-MM-dd"), format(weekEnd, "yyyy-MM-dd")],
    queryFn: () => CALENDAR_QUERY.getSyncedEvents(
      format(weekStart, "yyyy-MM-dd"),
      format(weekEnd, "yyyy-MM-dd")
    ),
    enabled: (connections?.length ?? 0) > 0,
  });

  const getMeetingsForDay = useCallback((day: Date) => {
    return schedules?.schedules?.filter((s: any) =>
      isSameDay(new Date(s.scheduledAt), day)
    ) || [];
  }, [schedules?.schedules]);

  const getSyncedForDay = useCallback((day: Date) => {
    return syncedEvents?.filter((e) =>
      isSameDay(new Date(e.startTime), day)
    ) || [];
  }, [syncedEvents]);

  const getParticipantsForDay = useCallback((day: Date) => {
    const meetings = getMeetingsForDay(day);
    const participants: any[] = [];
    meetings.forEach((meeting: any) => {
      if (meeting.participants) {
        meeting.participants.slice(0, 3).forEach((p: any) => {
          if (!participants.find((ep) => ep.id === p.id)) {
            participants.push(p);
          }
        });
      }
    });
    return participants.slice(0, 3);
  }, [getMeetingsForDay]);

  const selectedMeetings = useMemo(() => getMeetingsForDay(selectedDate), [getMeetingsForDay, selectedDate]);
  const selectedSynced = useMemo(() => getSyncedForDay(selectedDate), [getSyncedForDay, selectedDate]);

  const handleDateSelect = useCallback((day: Date) => {
    setSelectedDate(day);
  }, []);

  const hasConnections = (connections?.length ?? 0) > 0;

  const formatTime = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="w-full">
      <div className="rounded-2xl border border-border bg-card/50 p-6 overflow-hidden transition-all duration-300 hover:border-border/80">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-medium text-foreground/70">
            This Week
          </h3>
          <Link
            href="/app/schedule"
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            View all
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Week Calendar */}
        <div className="grid grid-cols-7 gap-2 mb-5">
          {weekDays.map((day, index) => {
            const meetings = getMeetingsForDay(day);
            const synced = getSyncedForDay(day);
            const totalEvents = meetings.length + synced.length;
            const dayIsToday = isToday(day);
            const dayIsSelected = isSameDay(day, selectedDate);
            const participants = getParticipantsForDay(day);

            return (
              <button
                key={day.toISOString()}
                onClick={() => handleDateSelect(day)}
                className={cn(
                  "flex flex-col items-center py-3 rounded-xl transition-all cursor-pointer",
                  dayIsSelected
                    ? "bg-primary text-primary-foreground shadow-md"
                    : dayIsToday
                    ? "bg-primary/10 border border-primary/20 hover:bg-primary/20"
                    : "hover:bg-muted/50"
                )}
              >
                <span className={cn(
                  "text-[10px] uppercase font-medium",
                  dayIsSelected ? "text-primary-foreground/80" : "text-muted-foreground"
                )}>
                  {format(day, "EEE")}
                </span>
                <span className={cn(
                  "text-base font-semibold mt-1",
                  dayIsSelected
                    ? "text-primary-foreground"
                    : dayIsToday
                    ? "text-primary"
                    : "text-foreground/80"
                )}>
                  {format(day, "d")}
                </span>

                {/* Participant avatars or event dots */}
                <div className="flex items-center justify-center mt-2 h-5">
                  {participants.length > 0 ? (
                    <div className="flex -space-x-1.5">
                      {participants.slice(0, 2).map((p: any, i: number) => (
                        <Avatar key={p.id || i} className="h-4 w-4 border border-background">
                          <AvatarImage src={p.user?.image || p.image} alt={p.user?.name || p.name} />
                          <AvatarFallback className="text-[8px]">
                            {(p.user?.name || p.name || "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                      {participants.length > 2 && (
                        <div className={cn(
                          "h-4 w-4 rounded-full flex items-center justify-center text-[8px] font-medium border border-background",
                          dayIsSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                        )}>
                          +{participants.length - 2}
                        </div>
                      )}
                    </div>
                  ) : totalEvents > 0 ? (
                    <div className="flex gap-1">
                      {meetings.length > 0 && (
                        <div className={cn(
                          "w-2 h-2 rounded-full",
                          dayIsSelected ? "bg-primary-foreground/60" : "bg-primary"
                        )} />
                      )}
                      {synced.length > 0 && (
                        <div className={cn(
                          "w-2 h-2 rounded-full",
                          dayIsSelected ? "bg-primary-foreground/60" : "bg-emerald-500"
                        )} />
                      )}
                    </div>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Date Meetings */}
        <AnimatePresence mode="wait">
          {(selectedMeetings.length > 0 || selectedSynced.length > 0) && (
            <motion.div
              key={selectedDate.toISOString()}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="mb-4 space-y-2"
            >
              <div className="text-xs font-medium text-muted-foreground mb-2">
                {isToday(selectedDate) ? "Today" : format(selectedDate, "EEEE, MMM d")}
              </div>
              {selectedMeetings.slice(0, 3).map((meeting: any) => (
                <motion.div
                  key={meeting.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-3 rounded-xl border border-border/50 bg-muted/30 p-3 transition-all hover:border-border hover:bg-muted/50"
                >
                  <div className="rounded-lg bg-primary/10 p-2">
                    <Video className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium text-foreground/80">
                      {meeting.title}
                    </p>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {formatTime(meeting.scheduledAt)}
                      </span>
                      {meeting.participants?.length > 0 && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Users className="h-3 w-3" />
                          {meeting.participants.length}
                        </span>
                      )}
                    </div>
                  </div>
                  {meeting.participants?.length > 0 && (
                    <div className="flex -space-x-2">
                      {meeting.participants.slice(0, 3).map((p: any, i: number) => (
                        <Avatar key={p.id || i} className="h-6 w-6 border-2 border-background">
                          <AvatarImage src={p.user?.image || p.image} alt={p.user?.name || p.name} />
                          <AvatarFallback className="text-[10px]">
                            {(p.user?.name || p.name || "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                    </div>
                  )}
                </motion.div>
              ))}
              {selectedMeetings.length > 3 && (
                <Link
                  href="/app/schedule"
                  className="block text-center text-xs text-muted-foreground hover:text-foreground py-2"
                >
                  +{selectedMeetings.length - 3} more meetings
                </Link>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* No meetings message for selected date */}
        <AnimatePresence mode="wait">
          {selectedMeetings.length === 0 && selectedSynced.length === 0 && (
            <motion.div
              key="no-meetings"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mb-4 py-4 text-center text-sm text-muted-foreground"
            >
              No meetings on {isToday(selectedDate) ? "today" : format(selectedDate, "MMM d")}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Integration Status */}
        <div className="flex items-center justify-between rounded-xl border border-border/50 bg-muted/30 p-3">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-muted p-2">
              <Link2 className="h-4 w-4 text-muted-foreground" />
            </div>
            <span className="text-sm text-foreground/80">Integrations</span>
          </div>

          {connectionsLoading ? (
            <div className="h-6 w-24 bg-muted animate-pulse rounded-lg" />
          ) : hasConnections ? (
            <div className="flex items-center gap-2">
              {connections?.map((conn) => (
                <div
                  key={conn.id}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium",
                    conn.syncStatus === "active"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : conn.syncStatus === "error"
                      ? "bg-red-500/10 text-red-600 dark:text-red-400"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {conn.provider === "google" ? (
                    <GoogleIcon className="h-3.5 w-3.5" />
                  ) : (
                    <MicrosoftIcon className="h-3.5 w-3.5" />
                  )}
                  {conn.syncStatus === "active" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : conn.syncStatus === "error" ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <Link
              href="/app/settings"
              className="text-xs font-medium text-primary hover:text-primary/80 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 transition-colors"
            >
              Connect
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
