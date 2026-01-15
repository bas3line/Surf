"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Video, Phone, Calendar, FileText, ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type ActivityType = "call" | "meeting" | "recording" | "note";

interface ActivityItem {
  id: string;
  type: ActivityType;
  title: string;
  subtitle?: string;
  timestamp: string | Date;
  metadata?: {
    duration?: number;
    participants?: number;
  };
}

interface AnimatedRecentActivityProps {
  activities?: ActivityItem[];
  title?: string;
  emptyMessage?: string;
  enableAnimations?: boolean;
  onViewAll?: () => void;
  onActivityClick?: (activity: ActivityItem) => void;
  isLoading?: boolean;
}

const defaultProps: Partial<AnimatedRecentActivityProps> = {
  title: "Recent Activity",
  emptyMessage: "No recent activity",
  enableAnimations: true,
};

const activityConfig: Record<
  ActivityType,
  { icon: LucideIcon; color: string; label: string }
> = {
  call: { icon: Phone, color: "#5A8CEF", label: "Call" },
  meeting: { icon: Video, color: "#4B7A63", label: "Meeting" },
  recording: { icon: Video, color: "#9F7AEA", label: "Recording" },
  note: { icon: FileText, color: "#F6AD55", label: "Note" },
};

export function AnimatedRecentActivity(props: AnimatedRecentActivityProps) {
  const {
    activities = [],
    title,
    emptyMessage,
    enableAnimations,
    onViewAll,
    onActivityClick,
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
        staggerChildren: 0.08,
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

  const formatRelativeTime = (date: string | Date) => {
    const d = new Date(date);
    const now = new Date();
    const diff = now.getTime() - d.getTime();

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;

    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return null;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) {
      return `${mins}m ${secs}s`;
    }
    return `${secs}s`;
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
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-14 w-full animate-pulse rounded-xl bg-muted/50"
              />
            ))}
          </div>
        ) : activities.length > 0 ? (
          <div className="space-y-1">
            {activities.slice(0, 5).map((activity, index) => {
              const config = activityConfig[activity.type];
              const Icon = config.icon;

              return (
                <motion.div
                  key={activity.id}
                  variants={shouldAnimate ? itemVariants : {}}
                  className="group relative flex items-center gap-3 rounded-xl p-3 transition-all hover:bg-muted/50 cursor-pointer"
                  onClick={() => onActivityClick?.(activity)}
                >
                  {/* Timeline connector */}
                  {index < activities.length - 1 && (
                    <div className="absolute left-[26px] top-[42px] w-px h-[calc(100%-20px)] bg-border/50" />
                  )}

                  {/* Icon with ring */}
                  <motion.div
                    className="relative z-10 rounded-full p-2 ring-4 ring-background"
                    style={{ backgroundColor: `${config.color}20` }}
                    initial={shouldAnimate ? { scale: 0 } : {}}
                    animate={shouldAnimate ? { scale: 1 } : {}}
                    transition={{
                      delay: 0.2 + index * 0.08,
                      type: "spring",
                      stiffness: 300,
                      damping: 20,
                    }}
                  >
                    <Icon
                      className="h-3.5 w-3.5"
                      style={{ color: config.color }}
                    />
                  </motion.div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground/80 group-hover:text-foreground transition-colors">
                        {activity.title}
                      </p>
                      <span
                        className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: `${config.color}15`,
                          color: config.color,
                        }}
                      >
                        {config.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      {activity.subtitle && (
                        <span className="text-xs text-muted-foreground truncate">
                          {activity.subtitle}
                        </span>
                      )}
                      {activity.metadata?.duration && (
                        <span className="text-xs text-muted-foreground">
                          • {formatDuration(activity.metadata.duration)}
                        </span>
                      )}
                      {activity.metadata?.participants && (
                        <span className="text-xs text-muted-foreground">
                          • {activity.metadata.participants} participants
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Timestamp */}
                  <motion.span
                    className="text-xs text-muted-foreground shrink-0"
                    initial={shouldAnimate ? { opacity: 0 } : {}}
                    animate={shouldAnimate ? { opacity: 1 } : {}}
                    transition={{ delay: 0.4 + index * 0.05 }}
                  >
                    {formatRelativeTime(activity.timestamp)}
                  </motion.span>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <motion.div
            className="flex h-32 flex-col items-center justify-center text-center"
            initial={shouldAnimate ? { opacity: 0, scale: 0.9 } : {}}
            animate={shouldAnimate ? { opacity: 1, scale: 1 } : {}}
            transition={{ delay: 0.2 }}
          >
            <Phone className="text-muted-foreground/40 mb-3 h-10 w-10" />
            <p className="text-muted-foreground text-sm">{emptyMessage}</p>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
