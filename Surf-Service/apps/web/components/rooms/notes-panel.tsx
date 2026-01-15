"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { Textarea } from "@surf/ui/components/textarea";
import { ScrollArea } from "@surf/ui/components/scroll-area";
import { cn } from "@surf/ui/lib/utils";
import { FileText, Save, Download, Loader2 } from "lucide-react";
import { NOTES_QUERY } from "@/lib/QUERIES";
import type { MeetingNotes } from "@/lib/types";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebouncedCallback } from "use-debounce";

interface NotesPanelProps {
  callId: string;
  socket: WebSocket | null;
  userId: string;
}

export function NotesPanel({ callId, socket, userId }: NotesPanelProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("Meeting Notes");
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  // Fetch or create notes
  const { data: notes, isLoading } = useQuery({
    queryKey: ["notes", callId],
    queryFn: () => NOTES_QUERY.getOrCreateNotes(callId),
    enabled: !!callId,
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (data: { title?: string; content?: string }) =>
      NOTES_QUERY.updateNotes(notes!.id, data),
    onSuccess: () => {
      setLastSaved(new Date());
      setIsSaving(false);
    },
    onError: () => {
      alertToast.error("Failed to save notes");
      setIsSaving(false);
    },
  });

  // Initialize content from notes
  useEffect(() => {
    if (notes) {
      setTitle(notes.title);
      setContent(notes.content);
    }
  }, [notes]);

  // Debounced save
  const debouncedSave = useDebouncedCallback(
    (newTitle: string, newContent: string) => {
      if (!notes) return;
      setIsSaving(true);
      updateMutation.mutate({ title: newTitle, content: newContent });

      // Broadcast to other participants
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: "notes",
            callId,
            action: "update",
            title: newTitle,
            content: newContent,
            userId,
          })
        );
      }
    },
    1000
  );

  // Listen for notes updates from other participants
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (
          data.type === "notes" &&
          data.callId === callId &&
          data.userId !== userId
        ) {
          if (data.action === "update") {
            setTitle(data.title);
            setContent(data.content);
            setLastSaved(new Date());
          }
        }
      } catch {}
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, callId, userId]);

  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    debouncedSave(newTitle, content);
  };

  const handleContentChange = (newContent: string) => {
    setContent(newContent);
    debouncedSave(title, newContent);
  };

  const downloadNotes = () => {
    const blob = new Blob([`# ${title}\n\n${content}`], {
      type: "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = `${title.replace(/\s+/g, "-").toLowerCase()}.md`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  };

  const forceSave = () => {
    if (!notes) return;
    setIsSaving(true);
    updateMutation.mutate({ title, content });
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 border-b p-3">
        <FileText className="text-muted-foreground h-5 w-5" />
        <Input
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          className="border-none bg-transparent text-lg font-semibold focus-visible:ring-0"
          placeholder="Meeting Notes"
        />
        <div className="flex items-center gap-2">
          {isSaving ? (
            <span className="text-muted-foreground flex items-center gap-1 text-xs">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving...
            </span>
          ) : lastSaved ? (
            <span className="text-muted-foreground text-xs">
              Saved {lastSaved.toLocaleTimeString()}
            </span>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={forceSave}
            title="Save now"
            className="h-8 w-8"
          >
            <Save className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={downloadNotes}
            title="Download"
            className="h-8 w-8"
          >
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 p-3">
        <Textarea
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          className="h-full min-h-[300px] resize-none border-none bg-transparent focus-visible:ring-0"
          placeholder="Start taking notes..."
        />
      </div>

      {/* Footer with tips */}
      <div className="text-muted-foreground border-t p-2 text-xs">
        Notes are automatically saved and synced with all participants.
      </div>
    </div>
  );
}
