"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { Button } from "@surf/ui/components/button";
import { cn } from "@surf/ui/lib/utils";
import { REACTIONS_QUERY } from "@/lib/QUERIES";
import type { ReactionType, CallReaction } from "@/lib/types";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { Hand, Smile } from "lucide-react";

interface ReactionsBarProps {
  callId: string;
  socket: WebSocket | null;
  userId: string;
}

const REACTIONS: { type: ReactionType; emoji: string; label: string }[] = [
  { type: "thumbs_up", emoji: "👍", label: "Thumbs up" },
  { type: "thumbs_down", emoji: "👎", label: "Thumbs down" },
  { type: "heart", emoji: "❤️", label: "Heart" },
  { type: "clap", emoji: "👏", label: "Clap" },
  { type: "laugh", emoji: "😂", label: "Laugh" },
  { type: "surprised", emoji: "😮", label: "Surprised" },
  { type: "thinking", emoji: "🤔", label: "Thinking" },
  { type: "celebrate", emoji: "🎉", label: "Celebrate" },
];

interface FloatingReaction {
  id: string;
  emoji: string;
  userName: string;
  x: number;
}

export function ReactionsBar({ callId, socket, userId }: ReactionsBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [hasRaisedHand, setHasRaisedHand] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Send reaction
  const sendReaction = useCallback(
    async (type: ReactionType) => {
      try {
        const emoji = REACTIONS.find((r) => r.type === type)?.emoji || "👍";

        // Show locally immediately for instant feedback
        addFloatingReaction(emoji, "You");

        // Save to backend (async, don't block on it)
        REACTIONS_QUERY.sendReaction(callId, type).catch((err) => {
          console.error("Failed to save reaction to backend:", err);
        });

        // Broadcast via WebSocket for real-time display to others
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              type: "reaction",
              userId,
              roomId: callId,
              data: {
                reactionType: type,
                emoji,
              },
            })
          );
        }

        if (type === "raise_hand") {
          setHasRaisedHand(true);
        }
      } catch (err) {
        console.error("Failed to send reaction:", err);
        alertToast.error("Failed to send reaction");
      }

      setIsOpen(false);
    },
    [callId, socket, userId]
  );

  // Raise/lower hand
  const toggleHand = useCallback(async () => {
    try {
      if (hasRaisedHand) {
        // Lower hand - async backend call, don't block
        REACTIONS_QUERY.lowerHand(callId).catch((err) => {
          console.error("Failed to lower hand on backend:", err);
        });
        setHasRaisedHand(false);

        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              type: "reaction",
              userId,
              roomId: callId,
              data: {
                action: "lower_hand",
              },
            })
          );
        }
      } else {
        await sendReaction("raise_hand");
      }
    } catch (err) {
      console.error("Failed to toggle hand:", err);
      alertToast.error("Failed to update hand status");
    }
  }, [callId, hasRaisedHand, sendReaction, socket, userId]);

  // Add floating reaction animation
  const addFloatingReaction = (emoji: string, userName: string) => {
    const id = crypto.randomUUID();
    const x = Math.random() * 200 - 100; // Random x offset

    setFloatingReactions((prev) => [...prev, { id, emoji, userName, x }]);

    // Remove after animation
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 3000);
  };

  // Listen for reactions from other participants
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "reaction" && (data.roomId === callId || data.callId === callId)) {
          // Ignore our own reactions
          if (data.userId === userId) return;

          // Handle lower hand action
          if (data.data?.action === "lower_hand") {
            // Handle lower hand from others if needed
            return;
          }

          // Show floating reaction from others
          if (data.data?.emoji) {
            addFloatingReaction(
              data.data.emoji,
              data.data.userName || "Someone"
            );
          }
        }
      } catch (err) {
        // Ignore non-JSON messages or parsing errors
      }
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, callId, userId]);

  // Close popup when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative z-[60]" ref={containerRef}>
      {/* Floating reactions - simplified animation */}
      <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-[100]">
        {floatingReactions.map((reaction) => (
          <div
            key={reaction.id}
            className="absolute bottom-0 flex flex-col items-center animate-float-up"
            style={{ transform: `translateX(${reaction.x}px)` }}
          >
            <span className="text-4xl">{reaction.emoji}</span>
            <span className="bg-background/80 text-foreground mt-1 rounded px-2 py-0.5 text-xs">
              {reaction.userName}
            </span>
          </div>
        ))}
      </div>

      {/* Reactions popup */}
      {isOpen && (
        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 flex gap-1 rounded-xl border border-border bg-popover p-1.5 shadow-xl z-[70]">
          {REACTIONS.map((reaction) => (
            <button
              key={reaction.type}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                sendReaction(reaction.type);
              }}
              className="flex items-center justify-center size-9 rounded-lg text-xl hover:bg-muted active:scale-95"
              title={reaction.label}
            >
              {reaction.emoji}
            </button>
          ))}
        </div>
      )}

      {/* Trigger buttons */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsOpen(!isOpen);
          }}
          className={cn(
            "call-control-btn flex items-center justify-center size-9 rounded-lg border border-border/40 bg-background transition-all duration-150 hover:bg-muted",
            isOpen && "bg-muted border-primary/50"
          )}
          title="Reactions"
        >
          <Smile className="size-4 text-muted-foreground" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleHand();
          }}
          className={cn(
            "call-control-btn flex items-center justify-center size-9 rounded-lg border border-border/40 bg-background transition-all duration-150 hover:bg-muted",
            hasRaisedHand && "bg-amber-500 border-amber-500 hover:bg-amber-600 text-white"
          )}
          title={hasRaisedHand ? "Lower hand" : "Raise hand"}
        >
          <Hand className={cn("size-4", hasRaisedHand ? "text-white" : "text-muted-foreground")} />
        </button>
      </div>
    </div>
  );
}
