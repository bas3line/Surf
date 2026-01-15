/**
 * Common Fixtures
 * Factory functions for common test data
 */

import type { FixtureOptions } from "../types.js";

// ============ Call Fixtures ============

export interface MockCall {
  id: string;
  roomId: string;
  hostId: string;
  title: string;
  status: "waiting" | "active" | "ended";
  startedAt: Date | null;
  endedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  maxParticipants: number;
  isRecording: boolean;
}

let callSequence = 0;

const defaultCall: MockCall = {
  id: "",
  roomId: "",
  hostId: "",
  title: "Test Call",
  status: "waiting",
  startedAt: null,
  endedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  maxParticipants: 10,
  isRecording: false,
};

export function createCallFixture(
  hostId: string,
  options: FixtureOptions<MockCall> = {}
): MockCall {
  const seq = options.sequence ?? ++callSequence;
  return {
    ...defaultCall,
    id: `call-${seq}`,
    roomId: `room-${seq}`,
    hostId,
    title: `Test Call ${seq}`,
    ...options.overrides,
    createdAt: options.overrides?.createdAt ?? new Date(),
    updatedAt: options.overrides?.updatedAt ?? new Date(),
  };
}

export function createActiveCallFixture(
  hostId: string,
  options: FixtureOptions<MockCall> = {}
): MockCall {
  return createCallFixture(hostId, {
    ...options,
    overrides: {
      status: "active",
      startedAt: new Date(),
      ...options.overrides,
    },
  });
}

// ============ Contact Fixtures ============

export interface MockContact {
  id: string;
  userId: string;
  contactId: string;
  status: "pending" | "accepted" | "blocked";
  createdAt: Date;
  updatedAt: Date;
}

let contactSequence = 0;

export function createContactFixture(
  userId: string,
  contactId: string,
  options: FixtureOptions<MockContact> = {}
): MockContact {
  const seq = options.sequence ?? ++contactSequence;
  return {
    id: `contact-${seq}`,
    userId,
    contactId,
    status: "accepted",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...options.overrides,
  };
}

// ============ Notification Fixtures ============

export interface MockNotification {
  id: string;
  userId: string;
  type: "call" | "contact" | "system" | "message";
  title: string;
  body: string;
  read: boolean;
  data: Record<string, unknown>;
  createdAt: Date;
}

let notificationSequence = 0;

export function createNotificationFixture(
  userId: string,
  options: FixtureOptions<MockNotification> = {}
): MockNotification {
  const seq = options.sequence ?? ++notificationSequence;
  return {
    id: `notification-${seq}`,
    userId,
    type: "system",
    title: `Notification ${seq}`,
    body: "This is a test notification",
    read: false,
    data: {},
    createdAt: new Date(),
    ...options.overrides,
  };
}

// ============ Recording Fixtures ============

export interface MockRecording {
  id: string;
  callId: string;
  userId: string;
  url: string;
  duration: number;
  size: number;
  status: "processing" | "ready" | "failed";
  createdAt: Date;
}

let recordingSequence = 0;

export function createRecordingFixture(
  callId: string,
  userId: string,
  options: FixtureOptions<MockRecording> = {}
): MockRecording {
  const seq = options.sequence ?? ++recordingSequence;
  return {
    id: `recording-${seq}`,
    callId,
    userId,
    url: `https://storage.test.com/recordings/${seq}.mp4`,
    duration: 60,
    size: 1024 * 1024,
    status: "ready",
    createdAt: new Date(),
    ...options.overrides,
  };
}

// ============ Schedule Fixtures ============

export interface MockScheduledMeeting {
  id: string;
  hostId: string;
  title: string;
  description: string;
  scheduledAt: Date;
  duration: number;
  timezone: string;
  status: "scheduled" | "started" | "cancelled" | "completed";
  createdAt: Date;
  updatedAt: Date;
}

let scheduleSequence = 0;

export function createScheduledMeetingFixture(
  hostId: string,
  options: FixtureOptions<MockScheduledMeeting> = {}
): MockScheduledMeeting {
  const seq = options.sequence ?? ++scheduleSequence;
  return {
    id: `schedule-${seq}`,
    hostId,
    title: `Scheduled Meeting ${seq}`,
    description: "A test scheduled meeting",
    scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
    duration: 60,
    timezone: "UTC",
    status: "scheduled",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...options.overrides,
  };
}

// ============ Reset Functions ============

export function resetCommonSequences(): void {
  callSequence = 0;
  contactSequence = 0;
  notificationSequence = 0;
  recordingSequence = 0;
  scheduleSequence = 0;
}
