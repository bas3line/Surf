"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Calendar, Clock, Users, Video, ArrowRight } from "lucide-react";

interface Meeting {
  id: string;
  title: string;
  scheduledAt: string | Date;
  participants?: number;
  isRecurring?: boolean;
}

interface AnimatedUpcomingCardProps {
  meetings?: Meeting[];
  title?: string;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  accentColor?: string;
  enableAnimations?: boolean;
  onViewAll?: () => void;
  onJoinMeeting?: (id: string) => void;
  isLoading?: boolean;
}

const defaultProps: Partial<AnimatedUpcomingCardProps> = {
  title: "Upcoming",
  emptyMessage: "No upcoming meetings",
  accentColor: "#5A8CEF",
  enableAnimations: true,
};

export function AnimatedUpcomingCard(props: AnimatedUpcomingCardProps) {
  const {
    meetings = [],
    title,
    emptyMessage,
    emptyIcon,
    accentColor,
    enableAnimations,
    onViewAll,
    onJoinMeeting,
    isLoading,
  } = { ...defaultProps, ...props };

  const shouldReduceMotion = useReducedMotion();
  const shouldAnimate = enableAnimations && !shouldReduceMotion;

  const containerVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 25,
      },
    },
  };

  const formatDate = (date: string | Date) => {
    const d = new Date(date);
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const isToday = d.toDateString() === now.toDateString();
    const isTomorrow = d.toDateString() === tomorrow.toDateString();

    const time = d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    if (isToday) return `Today, ${time}`;
    if (isTomorrow) return `Tomorrow, ${time}`;

    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const getTimeUntil = (date: string | Date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = d.getTime() - now.getTime();

    if (diff < 0) return "Started";

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `in ${days}d`;
    if (hours > 0) return `in ${hours}h`;
    if (minutes > 0) return `in ${minutes}m`;
    return "Now";
  };

  return (
    <motion.div
      className="w-full"
      initial={shouldAnimate ? "hidden" : "visible"}
      animate="visible"
      variants={shouldAnimate ? containerVariants : {}}
    >
      <div className="rounded-2xl border border-border bg-card/50 p-6 overflow-hidden transition-all duration-300 hover:border-border/80">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <motion.h3
            className="text-sm font-medium text-foreground/70"
            initial={shouldAnimate ? { opacity: 0, y: -10 } : {}}
            animate={shouldAnimate ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.1 }}
          >
            {title}
          </motion.h3>
          {onViewAll && (
            <motion.button
              onClick={onViewAll}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              initial={shouldAnimate ? { opacity: 0 } : {}}
              animate={shouldAnimate ? { opacity: 1 } : {}}
              transition={{ delay: 0.2 }}
            >
              View all
              <ArrowRight className="h-3 w-3" />
            </motion.button>
          )}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 w-full animate-pulse rounded-xl bg-muted/50"
              />
            ))}
          </div>
        ) : meetings.length > 0 ? (
          <div className="space-y-2">
            {meetings.slice(0, 4).map((meeting, index) => (
              <motion.div
                key={meeting.id}
                variants={shouldAnimate ? itemVariants : {}}
                className="group relative flex items-center gap-3 rounded-xl border border-border/50 bg-muted/30 p-3 transition-all hover:border-border hover:bg-muted/50"
              >
                {/* Time indicator dot */}
                <motion.div
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 rounded-r-full"
                  style={{ backgroundColor: accentColor }}
                  initial={shouldAnimate ? { scaleY: 0, opacity: 0 } : {}}
                  animate={shouldAnimate ? { scaleY: 1, opacity: 0.7 } : {}}
                  transition={{ delay: 0.3 + index * 0.1 }}
                />

                {/* Icon */}
                <div className="rounded-lg bg-muted p-2.5 ml-1">
                  <Video className="h-4 w-4 text-muted-foreground" />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-foreground/80 group-hover:text-foreground transition-colors">
                    {meeting.title}
                  </p>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {formatDate(meeting.scheduledAt)}
                    </span>
                    {meeting.participants && meeting.participants > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Users className="h-3 w-3" />
                        {meeting.participants}
                      </span>
                    )}
                  </div>
                </div>

                {/* Time badge & Join button */}
                <div className="flex items-center gap-2">
                  <motion.span
                    className="text-xs font-medium px-2 py-1 rounded-md"
                    style={{
                      backgroundColor: `${accentColor}15`,
                      color: accentColor,
                    }}
                    initial={shouldAnimate ? { opacity: 0, scale: 0.8 } : {}}
                    animate={shouldAnimate ? { opacity: 1, scale: 1 } : {}}
                    transition={{ delay: 0.4 + index * 0.1 }}
                  >
                    {getTimeUntil(meeting.scheduledAt)}
                  </motion.span>
                  {onJoinMeeting && (
                    <motion.button
                      onClick={() => onJoinMeeting(meeting.id)}
                      className="opacity-0 group-hover:opacity-100 text-xs font-medium px-3 py-1.5 rounded-lg transition-all"
                      style={{
                        backgroundColor: accentColor,
                        color: "white",
                      }}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      Join
                    </motion.button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <motion.div
            className="flex h-32 flex-col items-center justify-center text-center"
            initial={shouldAnimate ? { opacity: 0, scale: 0.9 } : {}}
            animate={shouldAnimate ? { opacity: 1, scale: 1 } : {}}
            transition={{ delay: 0.2 }}
          >
            {emptyIcon || (
              <Calendar className="text-muted-foreground/40 mb-3 h-10 w-10" />
            )}
            <p className="text-muted-foreground text-sm">{emptyMessage}</p>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
