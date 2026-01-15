"use client";

import { useSession } from "@/components/providers/session";
import { notesApi, recordingsApi, type MeetingNotes } from "@/lib/ai-service";
import { Icons } from "@surf/ui/components/icons";
import { MorphPanel } from "@surf/ui/components/ai-input";
import { format } from "date-fns";
import {
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  ListChecks,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Users,
  MessageSquare,
  Send,
  HelpCircle,
  CheckCircle2,
  Share2,
  X,
  UserPlus,
  UserMinus,
} from "lucide-react";
import { useCallback, useEffect, useState, useRef, useMemo } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "";

interface Meeting {
  id: string;
  name: string | null;
  creatorId: string;
  createdAt: string;
  endedAt: string | null;
  aiTranscript: string | null;
  joinedAt: string;
}

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

interface DisplayActionItem {
  id: string;
  task: string;
  assignee?: string;
  dueDate?: string;
  completed: boolean;
  priority: "high" | "medium" | "low";
}

interface SharedWithUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  sharedAt: string;
}

interface DisplayNote extends Omit<MeetingNotes, "actionItems"> {
  meetingTitle: string;
  meetingDate: Date;
  participants: string[];
  actionItems: DisplayActionItem[];
  // Store structured transcript for viewing
  structuredTranscript?: TranscriptEntry[];
  // Store plain text transcript (for manually pasted transcripts)
  plainTextTranscript?: string;
  // User who owns this note
  userId?: string;
  // Sharing info
  sharedWith?: SharedWithUser[];
  isSharedWithMe?: boolean;
}

export default function AINotesPage() {
  const session = useSession();
  const [searchQuery, setSearchQuery] = useState("");
  const [notes, setNotes] = useState<DisplayNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<DisplayNote | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [transcriptInput, setTranscriptInput] = useState("");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [showMeetingsModal, setShowMeetingsModal] = useState(false);

  // Q&A state
  const [qnaQuestion, setQnaQuestion] = useState("");
  const [isAskingQuestion, setIsAskingQuestion] = useState(false);
  const [qnaHistory, setQnaHistory] = useState<Array<{ question: string; answer: string }>>([]);
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionFilter, setMentionFilter] = useState("");
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const qnaInputRef = useRef<HTMLInputElement>(null);

  // Sharing state
  const [showShareModal, setShowShareModal] = useState(false);
  const [contacts, setContacts] = useState<Array<{ id: string; name: string; email: string; image: string | null }>>([]);
  const [meetingParticipants, setMeetingParticipants] = useState<Array<{ id: string; name: string; email: string; image: string | null }>>([]);
  const [shareSearchQuery, setShareSearchQuery] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [isLoadingParticipants, setIsLoadingParticipants] = useState(false);

  // Fetch meetings with transcripts and saved notes from database
  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);

        // Fetch meetings with AI transcripts and saved notes in parallel
        const [meetingsResponse, notesResponse] = await Promise.all([
          fetch(`${API_BASE}/api/calls/with-transcripts`, {
            credentials: "include",
          }),
          fetch(`${API_BASE}/api/ai-notes`, {
            credentials: "include",
          }),
        ]);

        // Process meetings
        let fetchedMeetings: Meeting[] = [];
        if (meetingsResponse.ok) {
          const meetingsData = await meetingsResponse.json();
          fetchedMeetings = meetingsData.calls || [];
          setMeetings(fetchedMeetings);
        }

        // Process saved notes from database
        if (notesResponse.ok) {
          const notesData = await notesResponse.json();
          const dbNotes = notesData.notes || [];

          // Transform database notes to display format
          const parsedNotes: DisplayNote[] = dbNotes.map((note: {
            id: string;
            userId: string;
            callId: string | null;
            title: string;
            summary: string;
            keyPoints: string[];
            actionItems: Array<{ task: string; assignee?: string; dueDate?: string; priority: "high" | "medium" | "low" }>;
            decisions: string[];
            nextSteps: string[];
            topics: Array<{ name: string; duration: number; summary: string }>;
            highlights: Array<{ type: string; title: string; description: string; importance: string }>;
            sentiment: "positive" | "neutral" | "negative";
            participants: string[];
            meetingDate: string | null;
            createdAt: string;
            sharedWith?: SharedWithUser[];
            isSharedWithMe?: boolean;
          }) => {
            // Find matching meeting to get transcript
            const meeting = fetchedMeetings.find((m) => m.id === note.callId);
            let structuredTranscript: TranscriptEntry[] | undefined;

            if (meeting?.aiTranscript) {
              try {
                structuredTranscript = JSON.parse(meeting.aiTranscript);
              } catch {
                // If parsing fails, transcript is plain text
              }
            }

            return {
              id: note.id,
              meetingId: note.callId,
              meetingTitle: note.title,
              meetingDate: note.meetingDate ? new Date(note.meetingDate) : new Date(note.createdAt),
              participants: note.participants || [],
              summary: note.summary,
              keyPoints: note.keyPoints || [],
              actionItems: (note.actionItems || []).map((item, idx) => ({
                id: `action-${idx}`,
                task: item.task,
                assignee: item.assignee,
                dueDate: item.dueDate,
                completed: false,
                priority: item.priority,
              })),
              decisions: note.decisions || [],
              nextSteps: note.nextSteps || [],
              topics: note.topics || [],
              highlights: note.highlights || [],
              sentiment: note.sentiment,
              title: note.title,
              createdAt: note.createdAt,
              structuredTranscript,
              userId: note.userId,
              sharedWith: note.sharedWith || [],
              isSharedWithMe: note.isSharedWithMe || false,
            };
          });

          setNotes(parsedNotes);
        }
      } catch (error) {
        console.error("Failed to load data:", error);
        alertToast.error("Failed to load meeting notes");
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  const filteredNotes = notes.filter((n) =>
    n.meetingTitle.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const copyToClipboard = useCallback((text: string) => {
    navigator.clipboard.writeText(text);
    alertToast.success("Copied to clipboard");
  }, []);

  // Save note to database
  const saveNoteToDb = useCallback(async (note: DisplayNote): Promise<DisplayNote | null> => {
    try {
      // Build action items, filtering out null/undefined values for optional fields
      const actionItems = note.actionItems.map((item) => {
        const actionItem: { task: string; priority: string; assignee?: string; dueDate?: string } = {
          task: item.task,
          priority: item.priority,
        };
        if (item.assignee) actionItem.assignee = item.assignee;
        if (item.dueDate) actionItem.dueDate = item.dueDate;
        return actionItem;
      });

      const payload: Record<string, unknown> = {
        title: note.meetingTitle,
        summary: note.summary,
        keyPoints: note.keyPoints,
        actionItems,
        decisions: note.decisions,
        nextSteps: note.nextSteps,
        topics: note.topics || [],
        highlights: note.highlights || [],
        sentiment: note.sentiment || "neutral",
        participants: note.participants,
        meetingDate: note.meetingDate.toISOString(),
      };

      // Only include callId if present
      if (note.meetingId) {
        payload.callId = note.meetingId;
      }

      const response = await fetch(`${API_BASE}/api/ai-notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error("API error response:", errorData);
        throw new Error(errorData.error || "Failed to save note to database");
      }

      const data = await response.json();
      // Return the note with the database ID
      return {
        ...note,
        id: data.note.id,
      };
    } catch (error) {
      console.error("Failed to save note to database:", error);
      return null;
    }
  }, []);

  // Convert structured transcript to plain text
  const structuredTranscriptToText = (transcript: TranscriptEntry[]): string => {
    return transcript
      .map((entry) => `${entry.speaker}: ${entry.text}`)
      .join("\n\n");
  };

  const generateNotes = useCallback(async () => {
    if (!transcriptInput.trim()) {
      alertToast.error("Please enter a transcript");
      return;
    }

    try {
      setIsGenerating(true);
      const generatedNotes = await notesApi.generate({
        transcript: transcriptInput,
        title: "New Meeting Notes",
        participants: session?.user?.name ? [session.user.name] : undefined,
      });

      const displayNote: DisplayNote = {
        ...generatedNotes,
        meetingTitle: generatedNotes.title,
        meetingDate: new Date(),
        participants: session?.user?.name ? [session.user.name] : [],
        actionItems: generatedNotes.actionItems.map((item, idx) => ({
          id: `action-${idx}`,
          task: item.task,
          assignee: item.assignee,
          dueDate: item.dueDate,
          completed: false,
          priority: item.priority,
        })),
        plainTextTranscript: transcriptInput,
      };

      // Save to database
      const savedNote = await saveNoteToDb(displayNote);
      if (savedNote) {
        setNotes((prev) => [savedNote, ...prev]);
        setSelectedNote(savedNote);
        alertToast.success("Notes generated successfully");
      } else {
        alertToast.error("Notes generated but failed to save to database");
      }
      setShowGenerateModal(false);
      setTranscriptInput("");
    } catch (error) {
      console.error("Failed to generate notes:", error);
      alertToast.error("Failed to generate notes. Make sure the AI service is running.");
    } finally {
      setIsGenerating(false);
    }
  }, [transcriptInput, session?.user?.name, saveNoteToDb]);

  // Generate notes from a meeting transcript
  const generateFromMeeting = useCallback(async (meeting: Meeting) => {
    if (!meeting.aiTranscript) {
      alertToast.error("This meeting has no AI transcript");
      return;
    }

    // Check if notes already exist for this meeting
    const existingNote = notes.find((n) => n.meetingId === meeting.id);
    if (existingNote) {
      setSelectedNote(existingNote);
      setShowMeetingsModal(false);
      alertToast.info("Notes already exist for this meeting");
      return;
    }

    try {
      setIsGenerating(true);
      setSelectedMeeting(meeting);

      const title = meeting.name || `Meeting ${meeting.id.slice(0, 8)}`;

      // Parse the structured transcript
      let transcript: string;
      let parsedStructuredTranscript: TranscriptEntry[] | undefined;
      try {
        parsedStructuredTranscript = JSON.parse(meeting.aiTranscript);
        transcript = structuredTranscriptToText(parsedStructuredTranscript!);
      } catch {
        // If parsing fails, use the raw string
        transcript = meeting.aiTranscript;
        parsedStructuredTranscript = undefined;
      }

      // Extract unique speakers as participants
      const speakerNames = parsedStructuredTranscript
        ? [...new Set(parsedStructuredTranscript.map((e) => e.speaker))]
        : session?.user?.name
        ? [session.user.name]
        : [];

      const generatedNotes = await notesApi.generate({
        transcript,
        meetingId: meeting.id,
        title,
        participants: speakerNames.length > 0 ? speakerNames : undefined,
      });

      const displayNote: DisplayNote = {
        ...generatedNotes,
        meetingId: meeting.id, // Explicitly set meetingId to link notes to the meeting
        meetingTitle: title,
        meetingDate: new Date(meeting.createdAt),
        participants: speakerNames,
        structuredTranscript: parsedStructuredTranscript,
        actionItems: generatedNotes.actionItems.map((item, idx) => ({
          id: `action-${idx}`,
          task: item.task,
          assignee: item.assignee,
          dueDate: item.dueDate,
          completed: false,
          priority: item.priority,
        })),
      };

      // Save to database
      const savedNote = await saveNoteToDb(displayNote);
      if (savedNote) {
        setNotes((prev) => [savedNote, ...prev]);
        setSelectedNote(savedNote);
        alertToast.success("Notes generated from meeting transcript");
      } else {
        alertToast.error("Notes generated but failed to save to database");
      }
      setShowMeetingsModal(false);
    } catch (error) {
      console.error("Failed to generate notes from meeting:", error);
      alertToast.error("Failed to generate notes. Make sure the AI service is running.");
    } finally {
      setIsGenerating(false);
      setSelectedMeeting(null);
    }
  }, [notes, session?.user?.name, saveNoteToDb]);

  // Delete a note from database
  const deleteNote = useCallback(async (noteId: string) => {
    try {
      const response = await fetch(`${API_BASE}/api/ai-notes/${noteId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to delete note");
      }

      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (selectedNote?.id === noteId) {
        setSelectedNote(null);
      }
      alertToast.success("Note deleted");
    } catch (error) {
      console.error("Failed to delete note:", error);
      alertToast.error("Failed to delete note");
    }
  }, [selectedNote]);

  // Get all meetings with transcripts (both with and without notes)
  const meetingsWithTranscripts = meetings.filter((m) => m.aiTranscript);

  // Fetch contacts for sharing (fallback)
  const fetchContacts = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/contacts`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setContacts(data.contacts || []);
      }
    } catch (error) {
      console.error("Failed to fetch contacts:", error);
    }
  }, []);

  // Fetch meeting participants for sharing
  const fetchMeetingParticipants = useCallback(async (meetingId: string) => {
    try {
      setIsLoadingParticipants(true);
      const response = await fetch(`${API_BASE}/api/calls/${meetingId}/participants`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        // Filter out the current user from participants
        const participants = (data.participants || []).filter(
          (p: { id: string }) => p.id !== session?.user?.id
        );
        setMeetingParticipants(participants);
      }
    } catch (error) {
      console.error("Failed to fetch meeting participants:", error);
      setMeetingParticipants([]);
    } finally {
      setIsLoadingParticipants(false);
    }
  }, [session?.user?.id]);

  // Open share modal and fetch participants/contacts
  const handleOpenShareModal = useCallback(async () => {
    setShowShareModal(true);
    setShareSearchQuery("");
    setMeetingParticipants([]);

    // If note is from a meeting, fetch meeting participants
    if (selectedNote?.meetingId) {
      await fetchMeetingParticipants(selectedNote.meetingId);
    } else {
      // Fallback to contacts for notes without meeting
      await fetchContacts();
    }
  }, [selectedNote?.meetingId, fetchMeetingParticipants, fetchContacts]);

  // Share note with a user
  const shareNote = useCallback(async (noteId: string, userId: string) => {
    try {
      setIsSharing(true);
      const response = await fetch(`${API_BASE}/api/ai-notes/${noteId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ userId }),
      });

      if (!response.ok) {
        throw new Error("Failed to share note");
      }

      // Refetch shared users for the note
      const sharedResponse = await fetch(`${API_BASE}/api/ai-notes/${noteId}/shared-with`, {
        credentials: "include",
      });
      if (sharedResponse.ok) {
        const data = await sharedResponse.json();
        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId ? { ...n, sharedWith: data.sharedWith } : n
          )
        );
        if (selectedNote?.id === noteId) {
          setSelectedNote((prev) => prev ? { ...prev, sharedWith: data.sharedWith } : null);
        }
      }

      alertToast.success("Note shared successfully");
    } catch (error) {
      console.error("Failed to share note:", error);
      alertToast.error("Failed to share note");
    } finally {
      setIsSharing(false);
    }
  }, [selectedNote]);

  // Unshare note from a user
  const unshareNote = useCallback(async (noteId: string, userId: string) => {
    try {
      setIsSharing(true);
      const response = await fetch(`${API_BASE}/api/ai-notes/${noteId}/share/${userId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Failed to unshare note");
      }

      // Update local state
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, sharedWith: (n.sharedWith || []).filter((u) => u.id !== userId) }
            : n
        )
      );
      if (selectedNote?.id === noteId) {
        setSelectedNote((prev) =>
          prev ? { ...prev, sharedWith: (prev.sharedWith || []).filter((u) => u.id !== userId) } : null
        );
      }

      alertToast.success("Note unshared");
    } catch (error) {
      console.error("Failed to unshare note:", error);
      alertToast.error("Failed to unshare note");
    } finally {
      setIsSharing(false);
    }
  }, [selectedNote]);

  // Filter shareable users based on search query and exclude already shared users
  // Prioritize meeting participants over general contacts
  const shareableUsers = useMemo(() => {
    const sharedUserIds = new Set((selectedNote?.sharedWith || []).map((u) => u.id));

    // Use meeting participants if available, otherwise fall back to contacts
    const sourceList = meetingParticipants.length > 0 ? meetingParticipants : contacts;

    return sourceList
      .filter((u) => !sharedUserIds.has(u.id))
      .filter(
        (u) =>
          u.name.toLowerCase().includes(shareSearchQuery.toLowerCase()) ||
          u.email.toLowerCase().includes(shareSearchQuery.toLowerCase())
      );
  }, [meetingParticipants, contacts, shareSearchQuery, selectedNote?.sharedWith]);

  // Check if current user owns the note
  const isNoteOwner = useCallback((note: DisplayNote | null) => {
    if (!note || !session?.user?.id) return false;
    return note.userId === session.user.id;
  }, [session?.user?.id]);

  // Reset Q&A when selecting a different note
  const handleSelectNote = useCallback((note: DisplayNote) => {
    setSelectedNote(note);
    setQnaQuestion("");
    setQnaHistory([]);
    setShowMentionDropdown(false);
  }, []);

  // Get unique speakers from transcript for @mentions
  const transcriptSpeakers = useMemo(() => {
    if (!selectedNote) return [];

    if (selectedNote.structuredTranscript && selectedNote.structuredTranscript.length > 0) {
      return [...new Set(selectedNote.structuredTranscript.map((e) => e.speaker))];
    }

    // For participants list as fallback
    return selectedNote.participants || [];
  }, [selectedNote]);

  // Filter speakers based on mention filter
  const filteredSpeakers = useMemo(() => {
    if (!mentionFilter) return transcriptSpeakers;
    return transcriptSpeakers.filter((speaker) =>
      speaker.toLowerCase().includes(mentionFilter.toLowerCase())
    );
  }, [transcriptSpeakers, mentionFilter]);

  // Handle input change for Q&A with @mention detection
  const handleQnaInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQnaQuestion(value);

    // Check for @ mention trigger
    const cursorPos = e.target.selectionStart || 0;
    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
      // Show dropdown if @ is at start or after a space, and no space after @
      const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
      if ((charBeforeAt === " " || lastAtIndex === 0) && !textAfterAt.includes(" ")) {
        setMentionFilter(textAfterAt);
        setShowMentionDropdown(true);
        setSelectedMentionIndex(0);
        return;
      }
    }

    setShowMentionDropdown(false);
    setMentionFilter("");
  }, []);

  // Insert mention into the question
  const insertMention = useCallback((speaker: string) => {
    const input = qnaInputRef.current;
    if (!input) return;

    const cursorPos = input.selectionStart || 0;
    const textBeforeCursor = qnaQuestion.slice(0, cursorPos);
    const textAfterCursor = qnaQuestion.slice(cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1) {
      const newText = textBeforeCursor.slice(0, lastAtIndex) + "@" + speaker + " " + textAfterCursor;
      setQnaQuestion(newText);

      // Set cursor position after the inserted mention
      setTimeout(() => {
        const newCursorPos = lastAtIndex + speaker.length + 2; // @ + name + space
        input.setSelectionRange(newCursorPos, newCursorPos);
        input.focus();
      }, 0);
    }

    setShowMentionDropdown(false);
    setMentionFilter("");
  }, [qnaQuestion]);

  // Ask a question about the transcript
  const handleAskQuestion = useCallback(async () => {
    if (!qnaQuestion.trim()) {
      return;
    }

    // Get transcript text (either structured or plain text)
    let transcript: string | null = null;
    if (selectedNote?.structuredTranscript && selectedNote.structuredTranscript.length > 0) {
      transcript = selectedNote.structuredTranscript
        .map((entry) => `${entry.speaker}: ${entry.text}`)
        .join("\n");
    } else if (selectedNote?.plainTextTranscript) {
      transcript = selectedNote.plainTextTranscript;
    }

    if (!transcript) {
      alertToast.error("No transcript available for Q&A");
      return;
    }

    try {
      setIsAskingQuestion(true);

      const result = await recordingsApi.askQuestion(transcript, qnaQuestion);
      setQnaHistory((prev) => [...prev, { question: qnaQuestion, answer: result.answer }]);
      setQnaQuestion("");
    } catch (error) {
      console.error("Failed to get answer:", error);
      alertToast.error("Failed to get answer. Make sure the AI service is running.");
    } finally {
      setIsAskingQuestion(false);
    }
  }, [qnaQuestion, selectedNote]);

  // Handle keyboard navigation in mention dropdown
  const handleQnaKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showMentionDropdown && filteredSpeakers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedMentionIndex((prev) =>
          prev < filteredSpeakers.length - 1 ? prev + 1 : 0
        );
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedMentionIndex((prev) =>
          prev > 0 ? prev - 1 : filteredSpeakers.length - 1
        );
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insertMention(filteredSpeakers[selectedMentionIndex] || "");
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setShowMentionDropdown(false);
        return;
      }
    }

    // Normal Enter to submit question
    if (e.key === "Enter" && !e.shiftKey && !showMentionDropdown) {
      e.preventDefault();
      handleAskQuestion();
    }
  }, [showMentionDropdown, filteredSpeakers, selectedMentionIndex, insertMention, handleAskQuestion]);

  const exportNote = useCallback((note: DisplayNote) => {
    const content = `# ${note.meetingTitle}
Date: ${format(note.meetingDate, "MMMM d, yyyy")}
Participants: ${note.participants.join(", ")}

## Summary
${note.summary}

## Key Points
${note.keyPoints.map((p) => `- ${p}`).join("\n")}

## Action Items
${note.actionItems.map((a) => `- [${a.completed ? "x" : " "}] ${a.task}${a.assignee ? ` (@${a.assignee})` : ""} [${a.priority}]`).join("\n")}

## Decisions
${note.decisions.map((d) => `- ${d}`).join("\n")}

## Next Steps
${note.nextSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}

---
Generated by Surf Meet AI Notes
`;

    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${note.meetingTitle.replace(/\s+/g, "-").toLowerCase()}-notes.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alertToast.success("Notes exported");
  }, []);

  // Download transcript as text file
  const downloadTranscript = useCallback((note: DisplayNote) => {
    let content: string;

    if (note.structuredTranscript && note.structuredTranscript.length > 0) {
      // Format structured transcript with timestamps
      content = `# Transcript: ${note.meetingTitle}\nDate: ${format(note.meetingDate, "MMMM d, yyyy")}\n\n`;
      content += note.structuredTranscript.map((entry) => {
        const minutes = Math.floor(entry.timestamp / 60);
        const seconds = Math.floor(entry.timestamp % 60);
        const timeStr = `[${minutes}:${seconds.toString().padStart(2, "0")}]`;
        return `${timeStr} ${entry.speaker}: ${entry.text}`;
      }).join("\n\n");
    } else if (note.plainTextTranscript) {
      content = `# Transcript: ${note.meetingTitle}\nDate: ${format(note.meetingDate, "MMMM d, yyyy")}\n\n${note.plainTextTranscript}`;
    } else {
      alertToast.error("No transcript available for this note");
      return;
    }

    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${note.meetingTitle.replace(/\s+/g, "-").toLowerCase()}-transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alertToast.success("Transcript downloaded");
  }, []);

  // Check if a meeting already has notes generated
  const meetingHasNotes = useCallback((meetingId: string) => {
    return notes.some((n) => n.meetingId === meetingId);
  }, [notes]);

  if (isLoading) {
    return (
      <div className="flex h-full flex-col bg-background overflow-hidden">
        <div className="flex h-full items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/20 border-t-muted-foreground/80" />
            <p className="text-sm text-muted-foreground">Loading meeting notes...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">AI Notes</h1>
            <p className="text-xs text-muted-foreground">
              {notes.length > 0 ? `${notes.length} meeting notes` : "AI-powered summaries"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {meetingsWithTranscripts.length > 0 && (
              <button
                onClick={() => setShowMeetingsModal(true)}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                From Meeting
              </button>
            )}
            <button
              onClick={() => setShowGenerateModal(true)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        <div className="flex h-full">
          {/* Notes List */}
          <div className="w-96 border-r border-border flex flex-col">
            {/* Search */}
            <div className="p-4 border-b border-border">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/20 py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-border/80 focus:outline-none"
                />
              </div>
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {filteredNotes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => handleSelectNote(note)}
                  className={`w-full text-left rounded-xl p-4 transition-all ${
                    selectedNote?.id === note.id
                      ? "bg-muted border border-border"
                      : "bg-muted/20 border border-transparent hover:bg-muted/40 hover:border-border/50"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      {format(note.meetingDate, "MMM d, yyyy")}
                    </span>
                    {note.meetingId && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400">
                        Meeting
                      </span>
                    )}
                    {note.isSharedWithMe && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400">
                        Shared with you
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-medium text-foreground/90 truncate mb-1">
                    {note.meetingTitle}
                  </h3>
                  <p className="text-xs text-muted-foreground line-clamp-2">{note.summary}</p>
                  <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground/70">
                    {note.participants.length > 0 && (
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {note.participants.length}
                      </span>
                    )}
                    {note.actionItems.length > 0 && (
                      <span className="flex items-center gap-1">
                        <ListChecks className="h-3 w-3" />
                        {note.actionItems.length} tasks
                      </span>
                    )}
                  </div>
                </button>
              ))}

              {filteredNotes.length === 0 && (
                <div className="flex h-48 flex-col items-center justify-center text-center p-4">
                  <Icons.aiNotesIcon className="h-10 w-10 text-muted-foreground/50 mb-3" />
                  <p className="text-sm text-muted-foreground">No notes found</p>
                  <button
                    onClick={() => setShowGenerateModal(true)}
                    className="mt-3 text-xs text-blue-400 hover:text-blue-300"
                  >
                    Generate your first notes
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Note Detail */}
          <div className="flex-1 overflow-auto p-6">
            {selectedNote ? (
              <div className="max-w-3xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground mb-2">
                      {selectedNote.meetingTitle}
                    </h2>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-4 w-4" />
                        {format(selectedNote.meetingDate, "EEEE, MMMM d, yyyy")}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users className="h-4 w-4" />
                        {selectedNote.participants.join(", ")}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyToClipboard(selectedNote.summary)}
                      className="flex h-9 items-center gap-2 rounded-lg bg-muted/50 px-3 text-sm text-foreground/60 transition-colors hover:bg-muted hover:text-foreground/80"
                    >
                      <Copy className="h-4 w-4" />
                      Copy
                    </button>
                    <button
                      onClick={() => exportNote(selectedNote)}
                      className="flex h-9 items-center gap-2 rounded-lg bg-muted/50 px-3 text-sm text-foreground/60 transition-colors hover:bg-muted hover:text-foreground/80"
                    >
                      <Download className="h-4 w-4" />
                      Export
                    </button>
                    {(selectedNote.structuredTranscript || selectedNote.plainTextTranscript) && (
                      <button
                        onClick={() => downloadTranscript(selectedNote)}
                        className="flex h-9 items-center gap-2 rounded-lg bg-muted/50 px-3 text-sm text-foreground/60 transition-colors hover:bg-muted hover:text-foreground/80"
                      >
                        <FileText className="h-4 w-4" />
                        Transcript
                      </button>
                    )}
                    {isNoteOwner(selectedNote) && (
                      <button
                        onClick={handleOpenShareModal}
                        className="flex h-9 items-center gap-2 rounded-lg bg-muted/50 px-3 text-sm text-foreground/60 transition-colors hover:bg-blue-500/20 hover:text-blue-400"
                      >
                        <Share2 className="h-4 w-4" />
                        Share
                        {(selectedNote.sharedWith?.length ?? 0) > 0 && (
                          <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500/30 text-xs text-blue-400">
                            {selectedNote.sharedWith?.length}
                          </span>
                        )}
                      </button>
                    )}
                    {!selectedNote.isSharedWithMe && (
                      <button
                        onClick={() => {
                          if (confirm("Are you sure you want to delete these notes?")) {
                            deleteNote(selectedNote.id);
                          }
                        }}
                        className="flex h-9 items-center gap-2 rounded-lg bg-muted/50 px-3 text-sm text-foreground/60 transition-colors hover:bg-red-500/20 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Summary */}
                <div className="rounded-2xl border border-border bg-muted/20 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="h-4 w-4 text-blue-400" />
                    <h3 className="text-sm font-medium text-foreground/70">Summary</h3>
                  </div>
                  <p className="text-foreground/60 leading-relaxed">{selectedNote.summary}</p>
                </div>

                {/* Key Points */}
                <div className="rounded-2xl border border-border bg-muted/20 p-5">
                  <h3 className="text-sm font-medium text-foreground/70 mb-4">Key Points</h3>
                  <ul className="space-y-2">
                    {selectedNote.keyPoints.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <ChevronRight className="h-4 w-4 mt-0.5 text-muted-foreground/70 flex-shrink-0" />
                        <span className="text-foreground/60">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Action Items */}
                {selectedNote.actionItems.length > 0 && (
                  <div className="rounded-2xl border border-border bg-muted/20 p-5">
                    <h3 className="text-sm font-medium text-foreground/70 mb-4">Action Items</h3>
                    <div className="space-y-3">
                      {selectedNote.actionItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-lg bg-muted/30 p-3"
                        >
                          <input
                            type="checkbox"
                            checked={item.completed}
                            readOnly
                            className="h-4 w-4 rounded border-border/80 bg-muted/50"
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <p
                                className={`text-sm ${
                                  item.completed ? "text-muted-foreground line-through" : "text-foreground/70"
                                }`}
                              >
                                {item.task}
                              </p>
                              <span
                                className={`text-xs px-1.5 py-0.5 rounded ${
                                  item.priority === "high"
                                    ? "bg-red-500/20 text-red-400"
                                    : item.priority === "medium"
                                    ? "bg-yellow-500/20 text-yellow-400"
                                    : "bg-green-500/20 text-green-400"
                                }`}
                              >
                                {item.priority}
                              </span>
                            </div>
                            {item.assignee && (
                              <p className="text-xs text-muted-foreground/70 mt-0.5">
                                Assigned to {item.assignee}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Decisions */}
                {selectedNote.decisions.length > 0 && (
                  <div className="rounded-2xl border border-border bg-muted/20 p-5">
                    <h3 className="text-sm font-medium text-foreground/70 mb-4">Decisions Made</h3>
                    <ul className="space-y-2">
                      {selectedNote.decisions.map((decision, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <div className="mt-1.5 h-2 w-2 rounded-full bg-green-500/50 flex-shrink-0" />
                          <span className="text-foreground/60">{decision}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Next Steps */}
                {selectedNote.nextSteps.length > 0 && (
                  <div className="rounded-2xl border border-border bg-muted/20 p-5">
                    <h3 className="text-sm font-medium text-foreground/70 mb-4">Next Steps</h3>
                    <ul className="space-y-2">
                      {selectedNote.nextSteps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground flex-shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-foreground/60">{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Q&A Section - Prominent position after summary */}
                {(selectedNote.structuredTranscript || selectedNote.plainTextTranscript) && (
                  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
                    <div className="flex items-center gap-2 mb-4">
                      <HelpCircle className="h-5 w-5 text-blue-400" />
                      <h3 className="text-sm font-medium text-foreground/90">Ask AI About This Meeting</h3>
                    </div>

                    {/* Question Input - Always visible at top */}
                    <div className="relative flex gap-2 mb-4">
                      <div className="relative flex-1">
                        <input
                          ref={qnaInputRef}
                          type="text"
                          placeholder="Ask a question... (use @ to mention participants)"
                          value={qnaQuestion}
                          onChange={handleQnaInputChange}
                          onKeyDown={handleQnaKeyDown}
                          disabled={isAskingQuestion}
                          className="w-full rounded-lg border border-border bg-muted/50 px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-blue-500/50 focus:outline-none disabled:opacity-50"
                        />
                        {/* Mention Dropdown */}
                        {showMentionDropdown && filteredSpeakers.length > 0 && (
                          <div className="absolute bottom-full left-0 mb-1 w-full max-w-xs rounded-lg border border-border bg-card shadow-lg overflow-hidden z-50">
                            <div className="px-3 py-1.5 border-b border-border">
                              <span className="text-xs text-muted-foreground">Participants</span>
                            </div>
                            <div className="max-h-40 overflow-auto">
                              {filteredSpeakers.map((speaker, idx) => (
                                <button
                                  key={speaker}
                                  onClick={() => insertMention(speaker)}
                                  className={`w-full px-3 py-2 text-left text-sm transition-colors ${
                                    idx === selectedMentionIndex
                                      ? "bg-blue-500/20 text-blue-400"
                                      : "text-foreground/70 hover:bg-muted/50"
                                  }`}
                                >
                                  <span className="text-blue-400">@</span>{speaker}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        onClick={handleAskQuestion}
                        disabled={isAskingQuestion || !qnaQuestion.trim()}
                        className="flex h-10 px-4 items-center justify-center gap-2 rounded-lg bg-blue-500/20 text-blue-400 transition-colors hover:bg-blue-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isAskingQuestion ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            <span className="text-sm">Ask</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Q&A History */}
                    {qnaHistory.length > 0 && (
                      <div className="space-y-4 max-h-80 overflow-auto border-t border-border pt-4">
                        {qnaHistory.map((item, idx) => (
                          <div key={idx} className="space-y-2">
                            <div className="flex gap-2">
                              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-500/20 shrink-0">
                                <span className="text-xs text-blue-400">Q</span>
                              </div>
                              <p className="text-sm text-foreground/80">{item.question}</p>
                            </div>
                            <div className="flex gap-2 ml-8">
                              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-green-500/20 shrink-0">
                                <span className="text-xs text-green-400">A</span>
                              </div>
                              <p className="text-sm text-foreground/60">{item.answer}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {qnaHistory.length === 0 && (
                      <p className="text-xs text-muted-foreground/70">
                        Try: "What were the main decisions?" or "What did @{transcriptSpeakers[0] || "participant"} say about..."
                      </p>
                    )}
                  </div>
                )}

                {/* Structured Transcript */}
                {selectedNote.structuredTranscript && selectedNote.structuredTranscript.length > 0 && (
                  <div className="rounded-2xl border border-border bg-muted/20 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-purple-400" />
                        <h3 className="text-sm font-medium text-foreground/70">Meeting Transcript</h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400">
                          {selectedNote.structuredTranscript.length} segments
                        </span>
                      </div>
                      <button
                        onClick={() => downloadTranscript(selectedNote)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground/60 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                    <div className="space-y-3 max-h-80 overflow-auto">
                      {selectedNote.structuredTranscript.map((entry, idx) => {
                        const minutes = Math.floor(entry.timestamp / 60);
                        const seconds = Math.floor(entry.timestamp % 60);
                        const timeStr = `${minutes}:${seconds.toString().padStart(2, "0")}`;

                        return (
                          <div key={idx} className="flex gap-3">
                            <div className="shrink-0 w-12 text-right">
                              <span className="text-xs text-muted-foreground/70 font-mono">{timeStr}</span>
                            </div>
                            <div className="flex-1">
                              <span className="text-xs font-medium text-purple-400 mr-2">
                                {entry.speaker}:
                              </span>
                              <span className="text-sm text-foreground/60">{entry.text}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Plain Text Transcript (for manually pasted) */}
                {selectedNote.plainTextTranscript && !selectedNote.structuredTranscript && (
                  <div className="rounded-2xl border border-border bg-muted/20 p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <h3 className="text-sm font-medium text-foreground/70">Original Transcript</h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                          Plain text
                        </span>
                      </div>
                      <button
                        onClick={() => downloadTranscript(selectedNote)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground/60 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                    <div className="max-h-80 overflow-auto">
                      <pre className="text-sm text-foreground/60 whitespace-pre-wrap font-sans leading-relaxed">
                        {selectedNote.plainTextTranscript}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Icons.aiNotesIcon className="h-16 w-16 text-foreground/10 mb-4" />
                <h3 className="text-lg font-medium text-muted-foreground mb-2">Select a meeting</h3>
                <p className="text-sm text-muted-foreground/70 max-w-xs">
                  Choose a meeting from the list to view AI-generated notes and action items
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Generate Notes Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-foreground">Generate AI Notes</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Paste your meeting transcript below and our AI will generate a comprehensive summary with action items.
            </p>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-foreground/60 mb-2 block">Meeting Transcript</label>
                <textarea
                  placeholder="Paste your meeting transcript here..."
                  value={transcriptInput}
                  onChange={(e) => setTranscriptInput(e.target.value)}
                  rows={10}
                  className="w-full rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-border/80 focus:outline-none resize-none"
                />
              </div>
            </div>
            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={() => {
                  setShowGenerateModal(false);
                  setTranscriptInput("");
                }}
                disabled={isGenerating}
                className="flex-1 rounded-lg bg-muted/50 py-3 text-sm font-medium text-foreground/60 transition-colors hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={generateNotes}
                disabled={isGenerating || !transcriptInput.trim()}
                className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-blue-500/20 py-3 text-sm font-medium text-blue-400 transition-colors hover:bg-blue-500/30 disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Notes
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Select Meeting Modal */}
      {showMeetingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-foreground">Generate Notes from Meeting</h2>
              <div className="flex items-center gap-2 text-xs text-purple-400">
                <MessageSquare className="h-4 w-4" />
                {meetingsWithTranscripts.length} meetings
              </div>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              Select a meeting with AI transcription to automatically generate notes.
            </p>
            <div className="space-y-2 max-h-96 overflow-auto">
              {meetingsWithTranscripts.map((meeting) => {
                const hasNotes = meetingHasNotes(meeting.id);
                let transcriptPreview = "";
                try {
                  const parsed: TranscriptEntry[] = JSON.parse(meeting.aiTranscript || "[]");
                  transcriptPreview = parsed.slice(0, 2).map(e => `${e.speaker}: ${e.text}`).join(" ");
                } catch {
                  transcriptPreview = meeting.aiTranscript?.slice(0, 150) || "";
                }

                return (
                  <button
                    key={meeting.id}
                    onClick={() => {
                      if (hasNotes) {
                        // Find and select the existing note
                        const existingNote = notes.find((n) => n.meetingId === meeting.id);
                        if (existingNote) {
                          handleSelectNote(existingNote);
                          setShowMeetingsModal(false);
                          alertToast.info("Notes already exist for this meeting");
                        }
                      } else {
                        generateFromMeeting(meeting);
                      }
                    }}
                    disabled={isGenerating}
                    className={`w-full text-left rounded-xl p-4 transition-all border ${
                      hasNotes
                        ? "bg-green-500/5 border-green-500/20 hover:bg-green-500/10"
                        : selectedMeeting?.id === meeting.id
                        ? "bg-purple-500/10 border-purple-500/30"
                        : "bg-muted/20 border-border hover:bg-white/[0.05] hover:border-border/80"
                    } disabled:opacity-50`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-lg flex-shrink-0 ${
                        hasNotes ? "bg-green-500/10" : "bg-muted/50"
                      }`}>
                        {hasNotes ? (
                          <CheckCircle2 className="h-5 w-5 text-green-500" />
                        ) : (
                          <MessageSquare className="h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-medium text-foreground/90 truncate">
                            {meeting.name || `Meeting ${meeting.id.slice(0, 8)}`}
                          </h3>
                          {hasNotes && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 shrink-0">
                              Notes Ready
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          <span>{format(new Date(meeting.createdAt), "MMM d, yyyy • h:mm a")}</span>
                        </div>
                        <p className="text-xs text-muted-foreground/70 mt-2 line-clamp-2">
                          {transcriptPreview}...
                        </p>
                      </div>
                      {selectedMeeting?.id === meeting.id && isGenerating && (
                        <Loader2 className="h-5 w-5 text-purple-400 animate-spin flex-shrink-0" />
                      )}
                    </div>
                  </button>
                );
              })}

              {meetingsWithTranscripts.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <MessageSquare className="h-10 w-10 text-foreground/20 mb-3" />
                  <p className="text-sm text-muted-foreground">No meetings with AI transcripts available</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">Enable AI Notes before joining a meeting</p>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={() => setShowMeetingsModal(false)}
                disabled={isGenerating}
                className="flex-1 rounded-lg bg-muted/50 py-3 text-sm font-medium text-foreground/60 transition-colors hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Note Modal */}
      {showShareModal && selectedNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-foreground">Share Notes</h2>
              <button
                onClick={() => setShowShareModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-foreground/60 hover:bg-muted hover:text-foreground/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Currently shared with */}
            {(selectedNote.sharedWith?.length ?? 0) > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-medium text-foreground/60 mb-2">Shared with</h3>
                <div className="space-y-2">
                  {selectedNote.sharedWith?.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between rounded-lg bg-muted/30 p-3"
                    >
                      <div className="flex items-center gap-3">
                        {user.image ? (
                          <img
                            src={user.image}
                            alt={user.name}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/20 text-blue-400 text-sm font-medium">
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="text-sm text-foreground/80">{user.name}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => unshareNote(selectedNote.id, user.id)}
                        disabled={isSharing}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground hover:bg-red-500/20 hover:text-red-400 disabled:opacity-50"
                        title="Remove access"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Search users to share */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-foreground/60">
                  {selectedNote?.meetingId ? "Meeting Participants" : "Add people"}
                </h3>
                {selectedNote?.meetingId && meetingParticipants.length > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-400">
                    {meetingParticipants.length} participants
                  </span>
                )}
              </div>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" />
                <input
                  type="text"
                  placeholder={selectedNote?.meetingId ? "Search participants..." : "Search contacts..."}
                  value={shareSearchQuery}
                  onChange={(e) => setShareSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-border bg-muted/20 py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-border/80 focus:outline-none"
                />
              </div>

              <div className="max-h-48 overflow-auto space-y-1">
                {isLoadingParticipants ? (
                  <div className="flex flex-col items-center justify-center py-6">
                    <Loader2 className="h-6 w-6 text-muted-foreground animate-spin mb-2" />
                    <p className="text-sm text-muted-foreground">Loading participants...</p>
                  </div>
                ) : shareableUsers.length > 0 ? (
                  shareableUsers.map((user) => (
                    <button
                      key={user.id}
                      onClick={() => shareNote(selectedNote.id, user.id)}
                      disabled={isSharing}
                      className="w-full flex items-center justify-between rounded-lg bg-muted/20 p-3 hover:bg-white/[0.05] disabled:opacity-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {user.image ? (
                          <img
                            src={user.image}
                            alt={user.name}
                            className="h-8 w-8 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/20 text-purple-400 text-sm font-medium">
                            {user.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="text-left">
                          <p className="text-sm text-foreground/80">{user.name}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                      <UserPlus className="h-4 w-4 text-muted-foreground" />
                    </button>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-6 text-center">
                    <Users className="h-8 w-8 text-foreground/20 mb-2" />
                    <p className="text-sm text-muted-foreground">
                      {shareSearchQuery
                        ? "No matching participants found"
                        : selectedNote?.meetingId
                        ? "No other participants in this meeting"
                        : "No contacts to share with"}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={() => setShowShareModal(false)}
                className="flex-1 rounded-lg bg-muted/50 py-3 text-sm font-medium text-foreground/60 transition-colors hover:bg-muted"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating AI Input */}
      {selectedNote && (
        <div className="fixed bottom-6 right-6 z-50">
          <MorphPanel />
        </div>
      )}

    </div>
  );
}
