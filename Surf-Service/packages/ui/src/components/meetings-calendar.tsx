"use client";

import React, { useState, useMemo } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { addMonths, format, subMonths } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Video, Users, Clock } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { Label, Pie, PieChart } from "recharts";

import { cn } from "../lib/utils";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "./chart";

type IconProps = React.HTMLAttributes<SVGElement>;

const Icons = {
  video: Video,
  users: Users,
  clock: Clock,
  oneOnOne: (props: IconProps) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  team: (props: IconProps) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M18 21a8 8 0 0 0-16 0" />
      <circle cx="10" cy="8" r="5" />
      <path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />
    </svg>
  ),
  standup: (props: IconProps) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
      <line x1="16" x2="16" y1="2" y2="6" />
      <line x1="8" x2="8" y1="2" y2="6" />
      <line x1="3" x2="21" y1="10" y2="10" />
      <path d="M8 14h.01" />
      <path d="M12 14h.01" />
      <path d="M16 14h.01" />
    </svg>
  ),
};

export interface Meeting {
  id: string;
  title: string;
  time: string;
  duration: number;
  type: "one-on-one" | "team" | "standup" | "video";
  participants?: string[];
  description?: string;
}

export interface MeetingEvent {
  title: string;
  time: string;
  color: string;
  bgcolor: string;
  barColor: string;
  dateColor: string;
}

interface CalendarEventProps {
  dates: MeetingEvent[];
}

const maxEvents = 2;

function EventCard({ date }: { date: MeetingEvent }) {
  return (
    <div
      className={cn(
        "relative flex h-10 w-full items-center gap-2 overflow-hidden rounded-md pl-1 transition-all",
        date.bgcolor
      )}
    >
      <div className={cn("h-8 w-1 rounded-sm", date.barColor)}></div>
      <div className="flex-col items-center justify-center">
        <h4 className={cn("text-sm font-bold", date.color)}>{date.title}</h4>
        <p className={cn("whitespace-pre text-xs", date.dateColor)}>
          {date.time}
        </p>
      </div>
    </div>
  );
}

function CalendarEvent({
  dates = [],
  dateInfo,
  weekday,
}: CalendarEventProps & { dateInfo?: string; weekday?: string }) {
  const extraCount = dates.length - maxEvents;
  return (
    <div
      className="rounded-3xl p-0.5 transition-shadow duration-300"
      style={{
        backgroundImage: `linear-gradient(to right, #4158D0, #C850C0, #FFCC70)`,
      }}
    >
      <div className="rounded-3xl size-full bg-gradient-to-r from-[#4158D0] via-[#C850C0] to-[#FFCC70]" />

      <div
        className={cn(
          "group relative flex size-52 flex-col overflow-hidden rounded-3xl border-2 bg-background p-4"
        )}
      >
        <div className="mb-2 text-sm font-bold">
          <p className="text-xl font-bold text-red-400">{weekday}</p>
        </div>
        <div className="flex gap-1">
          {dateInfo && (
            <p className="text-xl font-bold text-foreground">
              {new Date(dateInfo).getDate()}
            </p>
          )}
        </div>
        <div className="my-2 flex flex-1 flex-col gap-2">
          {dates.slice(0, maxEvents).map((date, index) => (
            <EventCard key={index} date={date} />
          ))}
        </div>
        {extraCount > 0 ? (
          <>
            <div className="flex h-8 w-full items-center justify-between rounded-md border-2 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 p-1">
              <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                +{extraCount} meeting{extraCount > 1 && "s"}
              </p>
              <p className="text-[10px] text-gray-500">MORE</p>
            </div>
            {dates.slice(maxEvents, maxEvents + 3).map((_, index) => (
              <div
                key={index}
                style={{
                  paddingInline: `${(index + 1) * 6}px`,
                }}
              >
                <div className="mt-[1px] h-[2px] w-full rounded-full bg-gray-100 dark:bg-gray-800" />
              </div>
            ))}
          </>
        ) : (
          <div className="w-full text-center text-xs font-bold text-gray-500">
            No more meetings
          </div>
        )}
      </div>
    </div>
  );
}

// Meeting type to color mapping
const meetingTypeColors = {
  "one-on-one": {
    color: "text-blue-900 dark:text-blue-100",
    bgcolor: "bg-blue-200 dark:bg-blue-900/50",
    barColor: "bg-blue-700 dark:bg-blue-500",
    dateColor: "text-blue-600 dark:text-blue-400",
  },
  team: {
    color: "text-purple-900 dark:text-purple-100",
    bgcolor: "bg-purple-200 dark:bg-purple-900/50",
    barColor: "bg-purple-700 dark:bg-purple-500",
    dateColor: "text-purple-600 dark:text-purple-400",
  },
  standup: {
    color: "text-green-900 dark:text-green-100",
    bgcolor: "bg-green-200 dark:bg-green-900/50",
    barColor: "bg-green-700 dark:bg-green-500",
    dateColor: "text-green-600 dark:text-green-400",
  },
  video: {
    color: "text-orange-900 dark:text-orange-100",
    bgcolor: "bg-orange-200 dark:bg-orange-900/50",
    barColor: "bg-orange-700 dark:bg-orange-500",
    dateColor: "text-orange-600 dark:text-orange-400",
  },
};

const meetingTypeIcons: Record<Meeting["type"], React.ComponentType<IconProps>> = {
  "one-on-one": Icons.oneOnOne,
  team: Icons.team,
  standup: Icons.standup,
  video: Icons.video,
};

export interface MeetingsCalendarProps {
  meetings?: Record<string, Meeting[]>;
  onDateSelect?: (date: Date) => void;
  onMeetingClick?: (meeting: Meeting) => void;
  className?: string;
}

// Transform meetings to calendar events format
function transformMeetingsToEvents(meetings: Meeting[]): {
  icons: React.ComponentType<IconProps>[];
  name: string;
  color: string;
  events: MeetingEvent[];
} {
  const icons = meetings.map((m) => meetingTypeIcons[m.type]);
  const events: MeetingEvent[] = meetings.map((meeting) => {
    const colors = meetingTypeColors[meeting.type];
    return {
      title: meeting.title,
      time: meeting.time,
      ...colors,
    };
  });

  return {
    icons,
    name: meetings.length === 1 ? meetings[0].title : `${meetings.length} Meetings`,
    color: "#4F46E5",
    events,
  };
}

// Sample meetings data
const sampleMeetings: Record<string, Meeting[]> = {
  "2024-10-02": [
    {
      id: "1",
      title: "Weekly Sync",
      time: "10:00 - 10:30",
      duration: 30,
      type: "standup",
      participants: ["John", "Sarah"],
    },
  ],
  "2024-10-07": [
    {
      id: "2",
      title: "Design Review",
      time: "14:00 - 15:00",
      duration: 60,
      type: "team",
      participants: ["Design Team"],
    },
    {
      id: "3",
      title: "1:1 with Manager",
      time: "16:00 - 16:30",
      duration: 30,
      type: "one-on-one",
      participants: ["Manager"],
    },
    {
      id: "4",
      title: "Product Demo",
      time: "17:00 - 18:00",
      duration: 60,
      type: "video",
      participants: ["Product Team", "Stakeholders"],
    },
    {
      id: "5",
      title: "Sprint Planning",
      time: "09:00 - 10:00",
      duration: 60,
      type: "team",
      participants: ["Dev Team"],
    },
  ],
  "2024-10-09": [
    {
      id: "6",
      title: "Client Call",
      time: "11:00 - 12:00",
      duration: 60,
      type: "video",
      participants: ["Client", "Sales"],
    },
  ],
  "2024-10-20": [
    {
      id: "7",
      title: "Team Standup",
      time: "09:30 - 09:45",
      duration: 15,
      type: "standup",
      participants: ["Team"],
    },
  ],
  "2024-10-26": [
    {
      id: "8",
      title: "Interview",
      time: "14:00 - 15:00",
      duration: 60,
      type: "one-on-one",
      participants: ["Candidate"],
    },
  ],
};

export function MeetingsCalendar({
  meetings = sampleMeetings,
  onDateSelect,
  onMeetingClick,
  className,
}: MeetingsCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date(2024, 9, 1)); // October 2024
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [showChart, setShowChart] = useState(false);

  // Transform meetings to events format
  const events = useMemo(() => {
    const transformed: Record<string, ReturnType<typeof transformMeetingsToEvents>> = {};
    for (const [date, meetingList] of Object.entries(meetings)) {
      transformed[date] = transformMeetingsToEvents(meetingList);
    }
    return transformed;
  }, [meetings]);

  // Chart config for meeting types
  const chartConfig: ChartConfig = {
    meetings: {
      label: "Meetings",
    },
    "one-on-one": {
      label: "1:1",
      color: "hsl(221, 83%, 53%)",
    },
    team: {
      label: "Team",
      color: "hsl(271, 91%, 65%)",
    },
    standup: {
      label: "Standup",
      color: "hsl(142, 76%, 36%)",
    },
    video: {
      label: "Video",
      color: "hsl(24, 95%, 53%)",
    },
  };

  // Calculate chart data from meetings
  const chartData = useMemo(() => {
    const counts: Record<string, number> = {
      "one-on-one": 0,
      team: 0,
      standup: 0,
      video: 0,
    };
    Object.values(meetings).forEach((meetingList) => {
      meetingList.forEach((meeting) => {
        counts[meeting.type]++;
      });
    });
    return [
      { type: "one-on-one", count: counts["one-on-one"], fill: "var(--color-one-on-one)" },
      { type: "team", count: counts.team, fill: "var(--color-team)" },
      { type: "standup", count: counts.standup, fill: "var(--color-standup)" },
      { type: "video", count: counts.video, fill: "var(--color-video)" },
    ].filter((d) => d.count > 0);
  }, [meetings]);

  const totalMeetings = useMemo(() => {
    return chartData.reduce((acc, curr) => acc + curr.count, 0);
  }, [chartData]);

  const handlePreviousMonth = () => {
    setCurrentDate((prevDate) => subMonths(prevDate, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate((prevDate) => addMonths(prevDate, 1));
  };

  const getEventIcons = (day: Date) => {
    const dateString = format(day, "yyyy-MM-dd");
    const event = events[dateString];

    if (!event) return null;

    return event.icons.slice(0, maxEvents).map((Icon, index) =>
      Icon ? (
        <Icon key={index} className="w-4 h-4 mt-2" />
      ) : (
        <span key={index} className="text-xs">
          M
        </span>
      )
    );
  };

  const renderDayContent = (day: Date) => {
    const dateString = format(day, "yyyy-MM-dd");
    const event = events[dateString];

    if (!event) return null;

    return (
      <div className="flex items-center justify-center space-x-1">
        {getEventIcons(day)}
        {event.icons.length > maxEvents && (
          <span className="text-xs rounded-full mt-2">
            +{event.icons.length - maxEvents}
          </span>
        )}
      </div>
    );
  };

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    onDateSelect?.(date);
  };

  return (
    <div className={cn("flex items-center justify-center border rounded-lg transform lg:scale-75 xl:scale-100 scale-[0.35] sm:scale-50", className)}>
      <div className="relative bg-zinc-950 dark:bg-zinc-950 p-4 md:p-6 rounded-lg max-w-5xl mx-auto text-white flex h-full">
        <div className="flex-1">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={handlePreviousMonth}
                className="p-2 rounded-full bg-zinc-900 hover:bg-zinc-800 transition-colors"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-2 rounded-full bg-zinc-900 hover:bg-zinc-800 transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <AnimatePresence mode="wait">
                <motion.h2
                  key={currentDate.toISOString()}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-2xl font-bold"
                >
                  {format(currentDate, "MMMM yyyy")}
                </motion.h2>
              </AnimatePresence>
            </div>
            <div
              onClick={() => setShowChart((prev) => !prev)}
              className="cursor-pointer hover:bg-zinc-800 p-2 rounded-lg transition-colors"
            >
              <p className="text-sm text-gray-400">This Month</p>
              <p className="text-xl font-bold">
                {totalMeetings} Meeting{totalMeetings !== 1 && "s"}
              </p>
            </div>
          </div>

          {/* Chart overlay */}
          <AnimatePresence>
            {showChart && (
              <motion.div
                key="chart"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="absolute inset-0 top-0 left-0 right-0 z-10 bg-zinc-950 rounded-lg"
              >
                <ChartContainer
                  config={chartConfig}
                  className="flex justify-center items-center h-full"
                >
                  <PieChart>
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent hideLabel />}
                    />
                    <Pie
                      data={chartData}
                      dataKey="count"
                      nameKey="type"
                      innerRadius={60}
                      strokeWidth={5}
                    >
                      <Label
                        content={({ viewBox }) => {
                          if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                            return (
                              <text
                                x={viewBox.cx}
                                y={viewBox.cy}
                                textAnchor="middle"
                                dominantBaseline="middle"
                                onClick={() => setShowChart((prev) => !prev)}
                                className="cursor-pointer"
                              >
                                <tspan
                                  x={viewBox.cx}
                                  y={viewBox.cy}
                                  className="fill-foreground text-3xl font-bold"
                                >
                                  {totalMeetings.toLocaleString()}
                                </tspan>
                                <tspan
                                  x={viewBox.cx}
                                  y={(viewBox.cy || 0) + 24}
                                  className="fill-muted-foreground"
                                >
                                  meetings
                                </tspan>
                              </text>
                            );
                          }
                        }}
                      />
                    </Pie>
                  </PieChart>
                </ChartContainer>
              </motion.div>
            )}
          </AnimatePresence>

          <DayPicker
            showOutsideDays={true}
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            month={currentDate}
            className="rounded-lg"
            classNames={{
              months:
                "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
              month: "space-y-4",
              caption_label: "text-sm font-medium",
              row: "flex w-full mt-2",
              day_selected:
                "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
              day_disabled: "text-muted-foreground opacity-50",
              day_range_middle:
                "aria-selected:bg-accent aria-selected:text-accent-foreground",
              day_hidden: "invisible",
              day_today: "bg-gray-700 text-white",
              day_outside: "text-gray-500",
              day: "rounded-lg hover:bg-gray-700 focus:bg-gray-700 focus:text-white",
              head_row: "flex items-center",
              head_cell: "text-gray-400 w-16 font-normal p-0 m-1",
              cell: "text-center p-0 relative [&:has([aria-selected])]:bg-gray-700 first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md",
              nav_button: "hover:bg-gray-700",
              nav_button_previous: "absolute left-1",
              nav_button_next: "absolute right-1",
              table: "w-full border-collapse space-y-1",
              caption: "hidden",
              nav: "hidden",
            }}
            formatters={{
              formatWeekdayName: (date) => format(date, "EEE"),
            }}
            components={{
              Day: ({ date }) => {
                const dateString = format(date, "yyyy-MM-dd");
                const dayEvents = events[dateString];
                const weekday = format(date, "EEEE");
                return (
                  <Tooltip.Provider>
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <motion.div
                          className="w-16 h-16 p-0 m-1 font-normal flex flex-col items-center justify-between relative cursor-pointer bg-zinc-900 rounded-xl hover:bg-zinc-800 transition-colors"
                          onClick={() => handleDateSelect(date)}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                        >
                          {renderDayContent(date)}
                          <span
                            className={`text-sm mt-auto ${
                              date.getMonth() !== currentDate.getMonth()
                                ? "text-gray-500"
                                : ""
                            }`}
                          >
                            {date.getDate()}
                          </span>
                        </motion.div>
                      </Tooltip.Trigger>
                      {dayEvents && (
                        <Tooltip.Portal>
                          <Tooltip.Content
                            className="text-white rounded-3xl shadow-lg z-50"
                            sideOffset={5}
                          >
                            <CalendarEvent
                              dates={dayEvents.events || []}
                              dateInfo={format(date, "MMMM d, yyyy")}
                              weekday={weekday}
                            />
                            <Tooltip.Arrow className="fill-gray-700" />
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      )}
                    </Tooltip.Root>
                  </Tooltip.Provider>
                );
              },
            }}
          />
        </div>

        {/* Right sidebar with selected date details */}
        <div className="relative w-1/3 ml-6 h-full">
          {selectedDate && (
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedDate.toISOString()}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.2 }}
                className="w-48 rounded-3xl border border-zinc-800 bg-zinc-950 p-4 font-sans text-white shadow-sm h-full"
              >
                <p className="text-lg mb-2">
                  {format(selectedDate, "MMMM d, yyyy")}
                </p>
                {events[format(selectedDate, "yyyy-MM-dd")] ? (
                  <div>
                    <div className="flex items-center mb-2">
                      <p className="font-bold flex-1">
                        {events[format(selectedDate, "yyyy-MM-dd")].name}
                      </p>
                      <div className="flex">
                        {events[format(selectedDate, "yyyy-MM-dd")].icons?.map(
                          (Icon, index) => (
                            <Icon key={index} className="size-4 ml-2" />
                          )
                        )}
                      </div>
                    </div>
                    <div className="my-2 flex flex-1 flex-col gap-2">
                      {events[format(selectedDate, "yyyy-MM-dd")].events.map(
                        (event, index) => (
                          <div
                            key={index}
                            onClick={() => {
                              const meetingList = meetings[format(selectedDate, "yyyy-MM-dd")];
                              if (meetingList?.[index]) {
                                onMeetingClick?.(meetingList[index]);
                              }
                            }}
                            className="cursor-pointer hover:opacity-80 transition-opacity"
                          >
                            <EventCard date={event} />
                          </div>
                        )
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-500">No meetings scheduled.</p>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}

export default MeetingsCalendar;
