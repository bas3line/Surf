"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";

interface DailyData {
  date: string;
  calls: number;
  duration: number;
}

interface AnimatedActivityChartProps {
  data?: DailyData[];
  title?: string;
  subtitle?: string;
  primaryColor?: string;
  secondaryColor?: string;
  enableAnimations?: boolean;
  onViewDetails?: () => void;
}

const defaultProps: Partial<AnimatedActivityChartProps> = {
  title: "Activity",
  subtitle: "Last 7 days",
  primaryColor: "#5A8CEF",
  secondaryColor: "#4B7A63",
  enableAnimations: true,
};

// Static mock data for demo (deterministic to avoid hydration mismatch)
const MOCK_DATA: DailyData[] = [
  { date: "Mon", calls: 3, duration: 45 },
  { date: "Tue", calls: 5, duration: 75 },
  { date: "Wed", calls: 2, duration: 30 },
  { date: "Thu", calls: 7, duration: 105 },
  { date: "Fri", calls: 4, duration: 60 },
  { date: "Sat", calls: 1, duration: 15 },
  { date: "Sun", calls: 3, duration: 45 },
];

export function AnimatedActivityChart(props: AnimatedActivityChartProps) {
  const {
    data,
    title,
    subtitle,
    primaryColor,
    secondaryColor,
    enableAnimations,
    onViewDetails,
  } = { ...defaultProps, ...props };

  const shouldReduceMotion = useReducedMotion();
  const shouldAnimate = enableAnimations && !shouldReduceMotion;

  const chartData = data || MOCK_DATA;
  const maxCalls = Math.max(...chartData.map((d) => d.calls), 1);
  const totalCalls = chartData.reduce((acc, d) => acc + d.calls, 0);
  const totalDuration = chartData.reduce((acc, d) => acc + d.duration, 0);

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

  const barVariants: Variants = {
    hidden: { scaleY: 0, opacity: 0 },
    visible: {
      scaleY: 1,
      opacity: 1,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 20,
      },
    },
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  return (
    <motion.div
      className="w-full"
      initial={shouldAnimate ? "hidden" : "visible"}
      animate="visible"
      variants={shouldAnimate ? containerVariants : {}}
    >
      <div className="rounded-2xl border border-border bg-card/50 p-6 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <motion.h3
              className="text-sm font-medium text-foreground/70"
              initial={shouldAnimate ? { opacity: 0, y: -10 } : {}}
              animate={shouldAnimate ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: 0.1 }}
            >
              {title}
            </motion.h3>
            <motion.p
              className="text-xs text-muted-foreground mt-0.5"
              initial={shouldAnimate ? { opacity: 0, y: -10 } : {}}
              animate={shouldAnimate ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: 0.2 }}
            >
              {subtitle}
            </motion.p>
          </div>
          {onViewDetails && (
            <motion.button
              onClick={onViewDetails}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              initial={shouldAnimate ? { opacity: 0 } : {}}
              animate={shouldAnimate ? { opacity: 1 } : {}}
              transition={{ delay: 0.3 }}
            >
              View all →
            </motion.button>
          )}
        </div>

        {/* Stats Summary */}
        <div className="flex items-center gap-6 mb-6">
          <motion.div
            className="flex items-center gap-2"
            initial={shouldAnimate ? { opacity: 0, x: -20 } : {}}
            animate={shouldAnimate ? { opacity: 1, x: 0 } : {}}
            transition={{ delay: 0.2 }}
          >
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: primaryColor }}
            />
            <span className="text-2xl font-bold text-foreground">
              {totalCalls}
            </span>
            <span className="text-xs text-muted-foreground">calls</span>
          </motion.div>
          <motion.div
            className="flex items-center gap-2"
            initial={shouldAnimate ? { opacity: 0, x: -20 } : {}}
            animate={shouldAnimate ? { opacity: 1, x: 0 } : {}}
            transition={{ delay: 0.3 }}
          >
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: secondaryColor }}
            />
            <span className="text-2xl font-bold text-foreground">
              {formatDuration(totalDuration)}
            </span>
            <span className="text-xs text-muted-foreground">total</span>
          </motion.div>
        </div>

        {/* Chart */}
        <div className="flex items-end justify-between gap-2 h-32">
          {chartData.map((day, index) => {
            const heightPercent = (day.calls / maxCalls) * 100;
            return (
              <motion.div
                key={day.date}
                className="flex-1 flex flex-col items-center gap-2"
                variants={shouldAnimate ? barVariants : {}}
                custom={index}
              >
                <div className="w-full h-24 flex items-end justify-center">
                  <motion.div
                    className="w-full max-w-[32px] rounded-t-lg"
                    style={{
                      height: `${heightPercent}%`,
                      backgroundColor: primaryColor,
                      opacity: 0.8,
                      originY: 1,
                    }}
                    initial={shouldAnimate ? { scaleY: 0 } : {}}
                    animate={shouldAnimate ? { scaleY: 1 } : {}}
                    transition={{
                      delay: 0.3 + index * 0.08,
                      type: "spring",
                      stiffness: 300,
                      damping: 20,
                    }}
                  />
                </div>
                <motion.span
                  className="text-xs text-muted-foreground"
                  initial={shouldAnimate ? { opacity: 0 } : {}}
                  animate={shouldAnimate ? { opacity: 1 } : {}}
                  transition={{ delay: 0.5 + index * 0.05 }}
                >
                  {day.date}
                </motion.span>
              </motion.div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
