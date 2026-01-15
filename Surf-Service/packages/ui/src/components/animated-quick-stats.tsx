"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface StatItem {
  label: string;
  value: number | string;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color?: string;
}

interface AnimatedQuickStatsProps {
  stats: StatItem[];
  enableAnimations?: boolean;
}

const defaultColors = [
  "#5A8CEF", // Blue
  "#4B7A63", // Green
  "#9F7AEA", // Purple
  "#F6AD55", // Orange
];

export function AnimatedQuickStats({
  stats,
  enableAnimations = true,
}: AnimatedQuickStatsProps) {
  const shouldReduceMotion = useReducedMotion();
  const shouldAnimate = enableAnimations && !shouldReduceMotion;

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.05,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        type: "spring",
        stiffness: 300,
        damping: 30,
      },
    },
  };

  return (
    <motion.div
      className="grid grid-cols-2 gap-4 sm:grid-cols-4"
      initial={shouldAnimate ? "hidden" : "visible"}
      animate="visible"
      variants={shouldAnimate ? containerVariants : {}}
    >
      {stats.map((stat, index) => {
        const color = stat.color || defaultColors[index % defaultColors.length];
        const Icon = stat.icon;

        return (
          <motion.div
            key={stat.label}
            variants={shouldAnimate ? itemVariants : {}}
            className="group relative overflow-hidden rounded-xl border border-border/30 bg-muted/20 p-5 transition-all duration-300 hover:bg-muted/40 hover:border-border/50"
          >
            {/* Decorative dots pattern - matching the stats card style */}
            <div className="absolute -right-4 -top-4 opacity-[0.03]">
              <svg width="80" height="80" viewBox="0 0 80 80">
                {[...Array(9)].map((_, i) => (
                  <circle
                    key={i}
                    cx={20 + (i % 3) * 20}
                    cy={20 + Math.floor(i / 3) * 20}
                    r="4"
                    fill="currentColor"
                    style={{ color }}
                  />
                ))}
              </svg>
            </div>

            {/* Left accent bar */}
            <motion.div
              className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full"
              style={{ backgroundColor: color }}
              initial={shouldAnimate ? { opacity: 0, scaleY: 0 } : {}}
              animate={shouldAnimate ? { opacity: 0.6, scaleY: 1 } : {}}
              transition={{ delay: 0.2 + index * 0.1, type: "spring" }}
            />

            {/* Content */}
            <div className="relative flex items-start justify-between pl-3">
              <div className="flex-1">
                {/* Label */}
                <motion.div
                  className="flex items-center gap-2 mb-3"
                  initial={shouldAnimate ? { opacity: 0, x: -10 } : {}}
                  animate={shouldAnimate ? { opacity: 1, x: 0 } : {}}
                  transition={{ delay: 0.15 + index * 0.1 }}
                >
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {stat.label}
                  </span>
                </motion.div>

                {/* Value */}
                <motion.div
                  className="text-3xl font-bold tracking-tight text-foreground"
                  initial={shouldAnimate ? { opacity: 0, y: 10, filter: "blur(4px)" } : {}}
                  animate={shouldAnimate ? { opacity: 1, y: 0, filter: "blur(0px)" } : {}}
                  transition={{ delay: 0.25 + index * 0.1, type: "spring", stiffness: 300, damping: 28 }}
                >
                  {typeof stat.value === "number"
                    ? stat.value.toLocaleString()
                    : stat.value}
                </motion.div>

                {/* Trend */}
                {stat.trend && (
                  <motion.div
                    className="mt-2 flex items-center gap-1.5"
                    initial={shouldAnimate ? { opacity: 0 } : {}}
                    animate={shouldAnimate ? { opacity: 1 } : {}}
                    transition={{ delay: 0.35 + index * 0.1 }}
                  >
                    <span
                      className={`text-xs font-medium ${
                        stat.trend.isPositive ? "text-emerald-500" : "text-rose-500"
                      }`}
                    >
                      {stat.trend.isPositive ? "+" : "-"}{Math.abs(stat.trend.value)}%
                    </span>
                    <span className="text-[10px] text-muted-foreground/60">vs last week</span>
                  </motion.div>
                )}
              </div>

              {/* Icon */}
              <motion.div
                className="rounded-lg p-2.5 border border-border/20"
                style={{ backgroundColor: `${color}10` }}
                initial={shouldAnimate ? { scale: 0.5, opacity: 0, rotate: -10 } : {}}
                animate={shouldAnimate ? { scale: 1, opacity: 1, rotate: 0 } : {}}
                transition={{
                  delay: 0.2 + index * 0.1,
                  type: "spring",
                  stiffness: 300,
                  damping: 20,
                }}
              >
                <Icon className="h-5 w-5" style={{ color }} />
              </motion.div>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
