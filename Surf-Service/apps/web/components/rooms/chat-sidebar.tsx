import { shortEnLocale } from "@/lib/utils";
import { sanitizeString, validateLength } from "@/lib/validation";
import { Button, buttonVariants } from "@surf/ui/components/button";
import { Icons } from "@surf/ui/components/icons";
import { Input } from "@surf/ui/components/input";
import { ScrollArea } from "@surf/ui/components/scroll-area";
import { UserProfile } from "@surf/ui/components/use-profile";
import { cn } from "@surf/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { X, FileText, BarChart3, MessageCircle, Users, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ParticipantsSidebar } from "./participants-sidebar";
import { WhiteboardPanel } from "./whiteboard-panel";
import { NotesPanel } from "./notes-panel";
import { PollsPanel } from "./polls-panel";
import { useCallContext } from "@/contexts/call-context";
import type { ActiveSection } from "@/lib/types";

// Security: Constants for rate limiting and validation
const MAX_MESSAGE_LENGTH = 2000;
const MAX_MESSAGES_PER_MINUTE = 30;
const MAX_MESSAGE_SIZE = 65536;

const CHAT_SECTIONS = [
  {
    key: "chat",
    label: "Chat",
    icon: MessageCircle,
  },
  {
    key: "participants",
    label: "People",
    icon: Users,
  },
  {
    key: "notes",
    label: "Notes",
    icon: FileText,
  },
  {
    key: "polls",
    label: "Polls",
    icon: BarChart3,
  },
];

interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  timestamp: number;
}

interface Participant {
  id: string;
  displayName: string;
  isCreator?: boolean;
  isMicOn?: boolean;
  isCameraOn?: boolean;
}

interface ChatSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  socket: WebSocket | null;
  userId: string;
  displayName: string;
  userAvatar?: string;
  participants?: Participant[];
  activeSection: ActiveSection | null;
  onActiveSectionChange: (section: ActiveSection | null) => void;
}

export function ChatSidebar({
  open,
  onOpenChange,
  socket,
  userId,
  displayName,
  userAvatar,
  participants = [],
  activeSection,
  onActiveSectionChange,
}: ChatSidebarProps) {
  const {
    state: { isCreator, callId },
  } = useCallContext();

  if (!open) return null;

  return (
    <div
      className="z-50 flex h-screen w-[380px] min-w-[380px] flex-col border-l border-border/50 bg-background"
    >
      {/* Header with tabs */}
      <div className="flex h-14 items-center justify-between border-b border-border/50 px-2">
        <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-lg">
          {CHAT_SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <button
                key={section.key}
                aria-pressed={activeSection === (section.key as typeof activeSection)}
                aria-label={`Show ${section.label}`}
                onClick={() => onActiveSectionChange(section.key as ActiveSection)}
                className={cn(
                  "relative flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md",
                  activeSection === section.key
                    ? "text-foreground bg-background shadow-sm border border-border/50"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {Icon && <Icon className="size-4" />}
                <span className="hidden sm:inline">{section.label}</span>
              </button>
            );
          })}
        </div>
        <button
          onClick={() => {
            onOpenChange(false);
            onActiveSectionChange(null);
          }}
          className="flex items-center justify-center size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Content area */}
      <div className="relative flex-1 overflow-hidden">
        {activeSection === "chat" && (
          <div className="absolute inset-0">
            <Messages
              socket={socket}
              userId={userId}
              displayName={displayName}
              userAvatar={userAvatar}
            />
          </div>
        )}

        {activeSection === "participants" && (
          <div className="absolute inset-0">
            <ParticipantsSidebar
              callId={callId || ""}
              isCreator={isCreator}
              participants={participants}
              currentUserId={userId}
            />
          </div>
        )}

        {activeSection === "whiteboard" && (
          <div className="absolute inset-0">
            <WhiteboardPanel
              callId={callId || ""}
              socket={socket}
              userId={userId}
            />
          </div>
        )}

        {activeSection === "notes" && (
          <div className="absolute inset-0">
            <NotesPanel
              callId={callId || ""}
              socket={socket}
              userId={userId}
            />
          </div>
        )}

        {activeSection === "polls" && (
          <div className="absolute inset-0">
            <PollsPanel
              callId={callId || ""}
              socket={socket}
              userId={userId}
              isCreator={isCreator}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const Messages = ({
  socket,
  userId,
  displayName,
  userAvatar,
}: {
  socket: WebSocket | null;
  userId: string;
  displayName: string;
  userAvatar: string | undefined;
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageCountRef = useRef<{ count: number; resetTime: number }>({
    count: 0,
    resetTime: Date.now() + 60000,
  });

  const {
    state: { isChatOpen, callId },
    dispatch,
  } = useCallContext();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        // Security: Check message size
        if (typeof event.data === 'string' && event.data.length > MAX_MESSAGE_SIZE) {
          console.error("[Chat] Message too large, ignored");
          return;
        }

        const data = JSON.parse(event.data);

        // Security: Validate message structure
        if (data.type === "chat" && data.message) {
          const msg = data.message;
          if (!msg.id || !msg.text || !msg.senderId || !msg.senderName) {
            console.error("[Chat] Invalid message format");
            return;
          }

          // Security: Validate message length
          if (!validateLength(msg.text, 1, MAX_MESSAGE_LENGTH)) {
            console.error("[Chat] Message text invalid length");
            return;
          }

          // Security: Sanitize the message text
          const sanitizedMessage: Message = {
            ...msg,
            text: sanitizeString(msg.text, MAX_MESSAGE_LENGTH),
            senderName: sanitizeString(msg.senderName, 100),
          };

          setMessages((prev) => [...prev, sanitizedMessage]);
          setTimeout(scrollToBottom, 100);
          if (msg.senderId !== userId && !isChatOpen) {
            dispatch({ type: "INCREMENT_UNREAD_CHAT" });
          }
        }
      } catch (err) {
        console.error("Error processing chat message:", err);
      }
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, userId, isChatOpen, dispatch]);

  const sendMessage = () => {
    if (!socket || !inputValue.trim() || socket.readyState !== WebSocket.OPEN)
      return;

    // Security: Validate message length
    const trimmed = inputValue.trim();
    if (!validateLength(trimmed, 1, MAX_MESSAGE_LENGTH)) {
      console.error("[Chat] Message too long");
      return;
    }

    // Security: Rate limiting
    const now = Date.now();
    if (now > messageCountRef.current.resetTime) {
      messageCountRef.current = { count: 1, resetTime: now + 60000 };
    } else if (messageCountRef.current.count >= MAX_MESSAGES_PER_MINUTE) {
      console.error("[Chat] Rate limit exceeded");
      return;
    } else {
      messageCountRef.current.count++;
    }

    // Security: Sanitize before sending
    const message: Message = {
      id: crypto.randomUUID(),
      text: sanitizeString(trimmed, MAX_MESSAGE_LENGTH),
      senderId: userId,
      senderName: sanitizeString(displayName, 100),
      senderAvatar: userAvatar,
      timestamp: Date.now(),
    };

    const payload = JSON.stringify({
      type: "chat",
      userId,
      roomId: callId,
      callId,
      message,
      timestamp: new Date().toISOString(),
    });

    // Security: Check payload size
    if (payload.length > MAX_MESSAGE_SIZE) {
      console.error("[Chat] Payload too large");
      return;
    }

    socket.send(payload);
    setInputValue("");

    // Add message to local state immediately for better UX
    setMessages((prev) => [...prev, message]);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Messages area */}
      <div className="flex-1 overflow-hidden">
        <ScrollArea className="h-full p-3">
          <div className="flex flex-col gap-3">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex items-center justify-center size-12 rounded-full bg-muted mb-3">
                  <MessageCircle className="size-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">No messages yet</p>
                <p className="text-xs text-muted-foreground/70 mt-1">Start the conversation</p>
              </div>
            ) : (
              messages.map((message) => {
                const isOwn = message.senderId === userId;
                return (
                  <div
                    key={message.id}
                    className={cn("flex gap-2", isOwn && "flex-row-reverse")}
                  >
                    <UserProfile
                      className="size-8 shrink-0"
                      name={message.senderName}
                      url={message.senderAvatar}
                    />
                    <div className={cn("flex flex-col gap-1 max-w-[75%]", isOwn && "items-end")}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground">
                          {isOwn ? "You" : message.senderName}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(message.timestamp), {
                            addSuffix: true,
                            locale: shortEnLocale,
                          })}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "rounded-xl px-3 py-2 text-sm",
                          isOwn
                            ? "bg-primary text-primary-foreground rounded-tr-sm"
                            : "bg-muted text-foreground rounded-tl-sm"
                        )}
                      >
                        {message.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>
      </div>

      {/* Input area */}
      <div className="border-t border-border/50 p-3">
        <div className="flex items-center gap-2">
          <Input
            placeholder="Type a message..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyPress}
            className="flex-1 h-10 bg-muted/50 border-border/50 focus-visible:ring-1 focus-visible:ring-primary/50"
          />
          <button
            onClick={sendMessage}
            disabled={!inputValue.trim()}
            className={cn(
              "flex items-center justify-center size-10 rounded-lg transition-colors",
              inputValue.trim()
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            )}
          >
            <Send className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
