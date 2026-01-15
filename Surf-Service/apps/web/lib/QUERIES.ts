import { apiClient } from "./api-client";
import type { Call, Whiteboard, MeetingNotes, Poll, CallReaction, ReactionType, WhiteboardElementData } from "./types";

export const CONTACTS_QUERY = {
  getContacts: async () => {
    const res = await apiClient.get("/contacts");
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to fetch contacts");
  },
  createContact: async (data: { email: string }) => {
    const res = await apiClient.post("/contacts/invite", {
      receiverEmail: data.email,
    });
    if (res.status === 200 || res.status === 201) {
      return res.data;
    }
    throw new Error("Failed to add contact");
  },
};

export const CALLS_QUERY = {
  createCall: async (data: { name: string; members: string[]; accessType?: "open" | "request" }) => {
    const res = await apiClient.post("/calls/create", data);
    if (res.status === 200 || res.status === 201) {
      return res.data as { callId: string };
    }
    throw new Error("Failed to create call");
  },
  getCalls: async () => {
    const res = await apiClient.get("/calls/participated");
    if (res.status === 200) {
      return res.data.calls as Call[];
    }
    throw new Error("Failed to fetch calls");
  },
  getCallParticipants: async (callId: string) => {
    const res = await apiClient.get(`/calls/${callId}/participants`);
    if (res.status === 200) {
      return res.data.participants;
    }
    throw new Error("Failed to fetch call participants");
  },
  inviteToCall: async (callId: string, email: string) => {
    const res = await apiClient.post(`/calls/${callId}/invite`, { email });
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to invite user to call");
  },
  hideCall: async (callId: string) => {
    const res = await apiClient.post(`/calls/${callId}/hide`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to hide call");
  },
};

export const SCHEDULE_QUERY = {
  createSchedule: async (data: {
    title: string;
    description?: string;
    scheduledAt: string;
    duration: number;
    inviteeEmail: string;
    recurrencePattern?: string;
    recurrenceEndDate?: string;
  }) => {
    const res = await apiClient.post("/schedule/create", data);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to schedule meeting");
  },
  getSchedules: async () => {
    const res = await apiClient.get("/schedule");
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to fetch scheduled meetings");
  },
  deleteSchedule: async (id: string) => {
    const res = await apiClient.delete(`/schedule/${id}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to delete scheduled meeting");
  },
  resendInvitation: async (id: string) => {
    const res = await apiClient.post(`/schedule/${id}/resend`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to resend invitation");
  },
  updateSchedule: async (
    id: string,
    data: {
      title?: string;
      description?: string;
      scheduledAt?: string;
      duration?: number;
    }
  ) => {
    const res = await apiClient.patch(`/schedule/${id}`, data);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to update meeting");
  },
};

export const WHITEBOARD_QUERY = {
  createWhiteboard: async (data: { callId: string; name?: string }) => {
    const res = await apiClient.post("/whiteboard/create", data);
    if (res.status === 200) {
      return res.data.whiteboard as Whiteboard;
    }
    throw new Error("Failed to create whiteboard");
  },
  getWhiteboards: async (callId: string) => {
    const res = await apiClient.get(`/whiteboard/call/${callId}`);
    if (res.status === 200) {
      return res.data.whiteboards as Whiteboard[];
    }
    throw new Error("Failed to fetch whiteboards");
  },
  getWhiteboard: async (whiteboardId: string) => {
    const res = await apiClient.get(`/whiteboard/${whiteboardId}`);
    if (res.status === 200) {
      return res.data.whiteboard as Whiteboard;
    }
    throw new Error("Failed to fetch whiteboard");
  },
  addElement: async (
    whiteboardId: string,
    data: { type: string; data: WhiteboardElementData }
  ) => {
    const res = await apiClient.post(`/whiteboard/${whiteboardId}/element`, data);
    if (res.status === 200) {
      return res.data.element;
    }
    throw new Error("Failed to add element");
  },
  updateElement: async (elementId: string, data: { data: WhiteboardElementData }) => {
    const res = await apiClient.patch(`/whiteboard/element/${elementId}`, data);
    if (res.status === 200) {
      return res.data.element;
    }
    throw new Error("Failed to update element");
  },
  deleteElement: async (elementId: string) => {
    const res = await apiClient.delete(`/whiteboard/element/${elementId}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to delete element");
  },
  clearWhiteboard: async (whiteboardId: string) => {
    const res = await apiClient.post(`/whiteboard/${whiteboardId}/clear`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to clear whiteboard");
  },
  renameWhiteboard: async (whiteboardId: string, name: string) => {
    const res = await apiClient.patch(`/whiteboard/${whiteboardId}/rename`, { name });
    if (res.status === 200) {
      return res.data.whiteboard as Whiteboard;
    }
    throw new Error("Failed to rename whiteboard");
  },
  deleteWhiteboard: async (whiteboardId: string) => {
    const res = await apiClient.delete(`/whiteboard/${whiteboardId}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to delete whiteboard");
  },
};

export const NOTES_QUERY = {
  createNotes: async (data: { callId: string; title?: string; content?: string }) => {
    const res = await apiClient.post("/notes/create", data);
    if (res.status === 200) {
      return res.data.notes as MeetingNotes;
    }
    throw new Error("Failed to create notes");
  },
  getNotes: async (callId: string) => {
    const res = await apiClient.get(`/notes/call/${callId}`);
    if (res.status === 200) {
      return res.data.notes as MeetingNotes[];
    }
    throw new Error("Failed to fetch notes");
  },
  getOrCreateNotes: async (callId: string) => {
    const res = await apiClient.get(`/notes/call/${callId}/default`);
    if (res.status === 200) {
      return res.data.notes as MeetingNotes;
    }
    throw new Error("Failed to get notes");
  },
  getNotesById: async (notesId: string) => {
    const res = await apiClient.get(`/notes/${notesId}`);
    if (res.status === 200) {
      return res.data.notes as MeetingNotes;
    }
    throw new Error("Failed to fetch notes");
  },
  updateNotes: async (notesId: string, data: { title?: string; content?: string }) => {
    const res = await apiClient.patch(`/notes/${notesId}`, data);
    if (res.status === 200) {
      return res.data.notes as MeetingNotes;
    }
    throw new Error("Failed to update notes");
  },
  deleteNotes: async (notesId: string) => {
    const res = await apiClient.delete(`/notes/${notesId}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to delete notes");
  },
};

export const POLLS_QUERY = {
  createPoll: async (data: {
    callId: string;
    question: string;
    options: string[];
    allowMultipleAnswers?: boolean;
    isAnonymous?: boolean;
  }) => {
    const res = await apiClient.post("/polls/create", data);
    if (res.status === 200) {
      return res.data.poll as Poll;
    }
    throw new Error("Failed to create poll");
  },
  getPolls: async (callId: string) => {
    const res = await apiClient.get(`/polls/call/${callId}`);
    if (res.status === 200) {
      return res.data.polls as Poll[];
    }
    throw new Error("Failed to fetch polls");
  },
  getPoll: async (pollId: string) => {
    const res = await apiClient.get(`/polls/${pollId}`);
    if (res.status === 200) {
      return res.data.poll as Poll;
    }
    throw new Error("Failed to fetch poll");
  },
  vote: async (pollId: string, optionIds: string[]) => {
    const res = await apiClient.post(`/polls/${pollId}/vote`, { optionIds });
    if (res.status === 200) {
      return res.data.poll as Poll;
    }
    throw new Error("Failed to vote");
  },
  removeVote: async (pollId: string) => {
    const res = await apiClient.delete(`/polls/${pollId}/vote`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to remove vote");
  },
  closePoll: async (pollId: string) => {
    const res = await apiClient.post(`/polls/${pollId}/close`);
    if (res.status === 200) {
      return res.data.poll as Poll;
    }
    throw new Error("Failed to close poll");
  },
  reopenPoll: async (pollId: string) => {
    const res = await apiClient.post(`/polls/${pollId}/reopen`);
    if (res.status === 200) {
      return res.data.poll as Poll;
    }
    throw new Error("Failed to reopen poll");
  },
  deletePoll: async (pollId: string) => {
    const res = await apiClient.delete(`/polls/${pollId}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to delete poll");
  },
};

export const REACTIONS_QUERY = {
  sendReaction: async (callId: string, type: ReactionType) => {
    const res = await apiClient.post("/reactions/send", { callId, type });
    if (res.status === 200) {
      return res.data.reaction as CallReaction;
    }
    throw new Error("Failed to send reaction");
  },
  getReactions: async (callId: string) => {
    const res = await apiClient.get(`/reactions/call/${callId}`);
    if (res.status === 200) {
      return res.data.reactions as CallReaction[];
    }
    throw new Error("Failed to fetch reactions");
  },
  getReactionSummary: async (callId: string) => {
    const res = await apiClient.get(`/reactions/call/${callId}/summary`);
    if (res.status === 200) {
      return res.data.summary as Array<{ type: ReactionType; count: number }>;
    }
    throw new Error("Failed to fetch reaction summary");
  },
  getRaisedHands: async (callId: string) => {
    const res = await apiClient.get(`/reactions/call/${callId}/raised-hands`);
    if (res.status === 200) {
      return res.data.raisedHands;
    }
    throw new Error("Failed to fetch raised hands");
  },
  lowerHand: async (callId: string) => {
    const res = await apiClient.post(`/reactions/call/${callId}/lower-hand`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to lower hand");
  },
};

// Analytics Queries
export type TimeRange = "today" | "week" | "month" | "quarter" | "year" | "all";

export interface MeetingStats {
  totalMeetings: number;
  totalDuration: number;
  averageDuration: number;
  totalParticipants: number;
  averageParticipants: number;
  completedMeetings: number;
  recurringMeetings: number;
  meetingsWithRecording: number;
  meetingsWithChat: number;
  meetingsWithPolls: number;
  meetingsWithWhiteboard: number;
}

export interface ParticipantStats {
  userId: string;
  userName: string;
  userEmail: string;
  userImage: string | null;
  meetingsAttended: number;
  totalDuration: number;
  averageDuration: number;
}

export interface TimeDistribution {
  hour: number;
  count: number;
  duration: number;
}

export interface DailyStats {
  date: string;
  meetings: number;
  participants: number;
  duration: number;
}

export interface MeetingDetail {
  callId: string;
  callName: string;
  createdAt: string;
  endedAt: string | null;
  participantCount: number;
  duration: number;
  chatMessageCount: number;
  pollCount: number;
  hasRecording: boolean;
  hasWhiteboard: boolean;
}

export interface AnalyticsDashboard {
  stats: MeetingStats;
  participants: ParticipantStats[];
  timeDistribution: TimeDistribution[];
  dailyStats: DailyStats[];
  recentMeetings: MeetingDetail[];
}

export const ANALYTICS_QUERY = {
  getDashboard: async (timeRange: TimeRange = "month"): Promise<AnalyticsDashboard> => {
    const res = await apiClient.get(`/analytics/dashboard?timeRange=${timeRange}`);
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to fetch analytics dashboard");
  },
  getStats: async (timeRange: TimeRange = "month"): Promise<MeetingStats> => {
    const res = await apiClient.get(`/analytics/stats?timeRange=${timeRange}`);
    if (res.status === 200) {
      return res.data.stats;
    }
    throw new Error("Failed to fetch meeting stats");
  },
  getParticipants: async (timeRange: TimeRange = "month"): Promise<ParticipantStats[]> => {
    const res = await apiClient.get(`/analytics/participants?timeRange=${timeRange}`);
    if (res.status === 200) {
      return res.data.participants;
    }
    throw new Error("Failed to fetch participant stats");
  },
  getTimeDistribution: async (timeRange: TimeRange = "month"): Promise<TimeDistribution[]> => {
    const res = await apiClient.get(`/analytics/time-distribution?timeRange=${timeRange}`);
    if (res.status === 200) {
      return res.data.distribution;
    }
    throw new Error("Failed to fetch time distribution");
  },
  getDailyStats: async (timeRange: TimeRange = "month"): Promise<DailyStats[]> => {
    const res = await apiClient.get(`/analytics/daily?timeRange=${timeRange}`);
    if (res.status === 200) {
      return res.data.dailyStats;
    }
    throw new Error("Failed to fetch daily stats");
  },
  getMeetings: async (
    timeRange: TimeRange = "month",
    limit = 20,
    offset = 0
  ): Promise<{ meetings: MeetingDetail[]; total: number }> => {
    const res = await apiClient.get(
      `/analytics/meetings?timeRange=${timeRange}&limit=${limit}&offset=${offset}`
    );
    if (res.status === 200) {
      return res.data;
    }
    throw new Error("Failed to fetch meeting details");
  },
};

// Calendar Integration Queries
export type CalendarProvider = "google" | "outlook";

export interface CalendarConnection {
  id: string;
  provider: CalendarProvider;
  email: string | null;
  syncStatus: "active" | "paused" | "error" | "disconnected";
  lastSyncAt: string | null;
  syncError: string | null;
  createdAt: string;
}

export interface SyncedCalendarEvent {
  id: string;
  title: string;
  description: string | null;
  startTime: string;
  endTime: string;
  allDay: boolean;
  location: string | null;
  meetingUrl: string | null;
  attendees: string | null;
  provider: CalendarProvider;
  externalEventId: string;
}

export const CALENDAR_QUERY = {
  getAuthUrl: async (provider: CalendarProvider): Promise<string> => {
    const res = await apiClient.get(`/calendar/auth/${provider}`);
    if (res.status === 200) {
      return res.data.authUrl;
    }
    throw new Error("Failed to get calendar auth URL");
  },
  getConnections: async (): Promise<CalendarConnection[]> => {
    const res = await apiClient.get("/calendar/connections");
    if (res.status === 200) {
      return res.data.connections;
    }
    throw new Error("Failed to fetch calendar connections");
  },
  deleteConnection: async (connectionId: string): Promise<void> => {
    const res = await apiClient.delete(`/calendar/connections/${connectionId}`);
    if (res.status !== 200) {
      throw new Error("Failed to delete calendar connection");
    }
  },
  syncCalendar: async (connectionId: string): Promise<number> => {
    const res = await apiClient.post(`/calendar/connections/${connectionId}/sync`);
    if (res.status === 200) {
      return res.data.syncedCount;
    }
    throw new Error("Failed to sync calendar");
  },
  getSyncedEvents: async (
    startDate: string,
    endDate: string
  ): Promise<SyncedCalendarEvent[]> => {
    const res = await apiClient.get(
      `/calendar/events?startDate=${startDate}&endDate=${endDate}`
    );
    if (res.status === 200) {
      return res.data.events;
    }
    throw new Error("Failed to fetch synced events");
  },
  exportToCalendar: async (
    connectionId: string,
    meetingId: string
  ): Promise<string> => {
    const res = await apiClient.post("/calendar/export", {
      connectionId,
      meetingId,
    });
    if (res.status === 200) {
      return res.data.externalEventId;
    }
    throw new Error("Failed to export meeting to calendar");
  },
};
