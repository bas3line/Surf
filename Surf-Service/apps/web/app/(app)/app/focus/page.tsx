"use client";

import {
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Target,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type SessionStatus = "idle" | "focus" | "break" | "paused";

export default function FocusModePage() {
  const [status, setStatus] = useState<SessionStatus>("idle");
  const [timeRemaining, setTimeRemaining] = useState(25 * 60);
  const [focusDuration, setFocusDuration] = useState(25);
  const [breakDuration, setBreakDuration] = useState(5);
  const [goal, setGoal] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  // Timer logic
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (status === "focus" || status === "break") {
      interval = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            // Timer completed
            if (status === "focus") {
              setStatus("break");
              setTimeRemaining(breakDuration * 60);
              // Play notification sound
              if (soundEnabled) {
                playSound();
              }
            } else {
              setStatus("idle");
              setTimeRemaining(focusDuration * 60);
              if (soundEnabled) {
                playSound();
              }
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status, focusDuration, breakDuration, soundEnabled]);

  const playSound = () => {
    // Create a simple notification sound using Web Audio API
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      oscillator.frequency.value = 440;
      oscillator.type = "sine";
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.5);
    } catch (e) {
      console.warn("Could not play sound:", e);
    }
  };

  const startFocus = useCallback(() => {
    setStatus("focus");
    setTimeRemaining(focusDuration * 60);
  }, [focusDuration]);

  const pauseSession = useCallback(() => {
    setStatus("paused");
  }, []);

  const resumeSession = useCallback(() => {
    const newStatus = timeRemaining > breakDuration * 60 ? "focus" : "break";
    setStatus(newStatus);
  }, [timeRemaining, breakDuration]);

  const resetSession = useCallback(() => {
    setStatus("idle");
    setTimeRemaining(focusDuration * 60);
    setGoal("");
  }, [focusDuration]);

  const skipToBreak = useCallback(() => {
    setStatus("break");
    setTimeRemaining(breakDuration * 60);
  }, [breakDuration]);

  const skipBreak = useCallback(() => {
    setStatus("idle");
    setTimeRemaining(focusDuration * 60);
  }, [focusDuration]);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const progress =
    status === "focus"
      ? ((focusDuration * 60 - timeRemaining) / (focusDuration * 60)) * 100
      : status === "break"
        ? ((breakDuration * 60 - timeRemaining) / (breakDuration * 60)) * 100
        : 0;

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Focus Mode</h1>
            <p className="text-xs text-muted-foreground">Stay focused and productive</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground/80"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground/80"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl">
          <div className="space-y-6">
              {/* Timer Display */}
              <div className="relative overflow-hidden rounded-3xl border border-border bg-muted/20 p-8">
                {/* Progress Ring Background */}
                <div className="flex flex-col items-center justify-center">
                  <div className="relative mb-6">
                    {/* Circular progress indicator */}
                    <svg className="h-64 w-64 -rotate-90">
                      <circle
                        cx="128"
                        cy="128"
                        r="120"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                        className="text-muted"
                      />
                      <circle
                        cx="128"
                        cy="128"
                        r="120"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                        strokeDasharray={2 * Math.PI * 120}
                        strokeDashoffset={2 * Math.PI * 120 * (1 - progress / 100)}
                        strokeLinecap="round"
                        className={`transition-all duration-1000 ${
                          status === "focus"
                            ? "text-red-500"
                            : status === "break"
                              ? "text-green-500"
                              : "text-muted-foreground/30"
                        }`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span
                        className={`text-6xl font-light tracking-tight ${
                          status === "focus"
                            ? "text-foreground"
                            : status === "break"
                              ? "text-green-400"
                              : "text-foreground/70"
                        }`}
                      >
                        {formatTime(timeRemaining)}
                      </span>
                      <span className="mt-2 text-sm font-medium uppercase tracking-wider text-muted-foreground">
                        {status === "focus"
                          ? "Focus Time"
                          : status === "break"
                            ? "Break Time"
                            : status === "paused"
                              ? "Paused"
                              : "Ready"}
                      </span>
                    </div>
                  </div>

                  {/* Goal Input */}
                  {status === "idle" && (
                    <div className="w-full max-w-md mb-6">
                      <div className="relative">
                        <Target className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          type="text"
                          placeholder="What's your focus goal?"
                          value={goal}
                          onChange={(e) => setGoal(e.target.value)}
                          className="w-full rounded-xl border border-border bg-muted/30 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-border/80 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Current Goal Display */}
                  {(status === "focus" || status === "paused") && goal && (
                    <div className="flex items-center gap-2 mb-6 rounded-lg bg-muted/50 px-4 py-2">
                      <Target className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-foreground/60">{goal}</span>
                    </div>
                  )}

                  {/* Controls */}
                  <div className="flex items-center gap-3">
                    {status === "idle" && (
                      <button
                        onClick={startFocus}
                        className="flex h-14 items-center gap-3 rounded-2xl bg-muted px-8 text-foreground transition-all hover:bg-muted/80"
                      >
                        <Play className="h-5 w-5" fill="currentColor" />
                        <span className="font-medium">Start Focus</span>
                      </button>
                    )}

                    {status === "focus" && (
                      <>
                        <button
                          onClick={pauseSession}
                          className="flex h-14 items-center gap-3 rounded-2xl bg-muted px-8 text-foreground transition-all hover:bg-muted/80"
                        >
                          <Pause className="h-5 w-5" />
                          <span className="font-medium">Pause</span>
                        </button>
                        <button
                          onClick={skipToBreak}
                          className="flex h-14 items-center gap-3 rounded-2xl bg-muted/50 px-6 text-muted-foreground transition-all hover:bg-muted hover:text-foreground/80"
                        >
                          <Coffee className="h-5 w-5" />
                          <span className="font-medium">Take Break</span>
                        </button>
                      </>
                    )}

                    {status === "paused" && (
                      <>
                        <button
                          onClick={resumeSession}
                          className="flex h-14 items-center gap-3 rounded-2xl bg-muted px-8 text-foreground transition-all hover:bg-muted/80"
                        >
                          <Play className="h-5 w-5" fill="currentColor" />
                          <span className="font-medium">Resume</span>
                        </button>
                        <button
                          onClick={resetSession}
                          className="flex h-14 items-center gap-3 rounded-2xl bg-muted/50 px-6 text-muted-foreground transition-all hover:bg-muted hover:text-foreground/80"
                        >
                          <RotateCcw className="h-5 w-5" />
                          <span className="font-medium">Reset</span>
                        </button>
                      </>
                    )}

                    {status === "break" && (
                      <>
                        <button
                          onClick={skipBreak}
                          className="flex h-14 items-center gap-3 rounded-2xl bg-green-500/20 px-8 text-green-400 transition-all hover:bg-green-500/30"
                        >
                          <Play className="h-5 w-5" fill="currentColor" />
                          <span className="font-medium">End Break</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

            {/* Settings Panel */}
            {showSettings && (
              <div className="rounded-2xl border border-border bg-muted/20 p-5">
                <h3 className="text-sm font-medium text-foreground/70 mb-4">Timer Settings</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground mb-2 block">
                      Focus Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="60"
                      value={focusDuration}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setFocusDuration(val);
                        if (status === "idle") {
                          setTimeRemaining(val * 60);
                        }
                      }}
                      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground focus:border-border/80 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-2 block">
                      Break Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={breakDuration}
                      onChange={(e) => setBreakDuration(parseInt(e.target.value))}
                      className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground focus:border-border/80 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
