"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { cn } from "../lib/utils";

interface ThemeToggleButtonProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function ThemeToggleButton({ className, size = "md" }: ThemeToggleButtonProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-9 w-9",
    lg: "h-10 w-10",
  };

  const iconSizeClasses = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-5 w-5",
  };

  if (!mounted) {
    return (
      <button
        className={cn(
          "flex items-center justify-center rounded-lg border border-border bg-background/50 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
          sizeClasses[size],
          className
        )}
        disabled
      >
        <div className={cn("animate-pulse bg-muted rounded", iconSizeClasses[size])} />
      </button>
    );
  }

  return (
    <button
      onClick={toggleTheme}
      className={cn(
        "flex items-center justify-center rounded-lg border border-border bg-background/50 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        sizeClasses[size],
        className
      )}
      title={`Current: ${theme === "dark" ? "Dark" : "Light"} (Click to toggle)`}
    >
      {theme === "dark" ? (
        <MoonIcon className={iconSizeClasses[size]} />
      ) : (
        <SunIcon className={iconSizeClasses[size]} />
      )}
    </button>
  );
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

