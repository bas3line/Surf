CREATE TYPE "public"."calendar_provider" AS ENUM('google', 'outlook');--> statement-breakpoint
CREATE TYPE "public"."calendar_sync_status" AS ENUM('active', 'paused', 'error', 'disconnected');--> statement-breakpoint
CREATE TYPE "public"."call_feedback_rating" AS ENUM('bad', 'not_bad', 'good');--> statement-breakpoint
CREATE TYPE "public"."call_invitation_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."call_join_request_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."contact_request_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."meeting_access_type" AS ENUM('open', 'request');--> statement-breakpoint
CREATE TYPE "public"."note_sentiment" AS ENUM('positive', 'neutral', 'negative');--> statement-breakpoint
CREATE TYPE "public"."poll_status" AS ENUM('active', 'closed');--> statement-breakpoint
CREATE TYPE "public"."reaction_type" AS ENUM('thumbs_up', 'thumbs_down', 'heart', 'clap', 'laugh', 'surprised', 'thinking', 'celebrate', 'raise_hand');--> statement-breakpoint
CREATE TYPE "public"."recording_status" AS ENUM('recording', 'processing', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."recurrence_pattern" AS ENUM('none', 'daily', 'weekly', 'biweekly', 'monthly');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_generated_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"call_id" text,
	"recording_id" text,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"key_points" text NOT NULL,
	"action_items" text NOT NULL,
	"decisions" text NOT NULL,
	"next_steps" text NOT NULL,
	"topics" text,
	"highlights" text,
	"sentiment" "note_sentiment" DEFAULT 'neutral' NOT NULL,
	"participants" text,
	"meeting_date" timestamp with time zone,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_note_shares" (
	"id" text PRIMARY KEY NOT NULL,
	"note_id" text NOT NULL,
	"shared_with_user_id" text NOT NULL,
	"shared_by_user_id" text NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"provider" "calendar_provider" NOT NULL,
	"access_token" text NOT NULL,
	"refresh_token" text,
	"token_expires_at" timestamp,
	"calendar_id" text,
	"email" text,
	"sync_status" "calendar_sync_status" DEFAULT 'active' NOT NULL,
	"last_sync_at" timestamp,
	"sync_error" text,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"user_email" text NOT NULL,
	"rating" "call_feedback_rating" NOT NULL,
	"comment" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"invitee_id" text,
	"invitee_email" text NOT NULL,
	"status" "call_invitation_status" NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_join_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"requester_id" text NOT NULL,
	"status" "call_join_request_status" NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_participants" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"joined_at" timestamp NOT NULL,
	"left_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "call_reactions" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"type" "reaction_type" NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_recordings" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"recorder_id" text NOT NULL,
	"status" "recording_status" DEFAULT 'recording' NOT NULL,
	"file_name" text,
	"file_size" bigint,
	"duration" integer,
	"storage_url" text,
	"storage_key" text,
	"thumbnail_url" text,
	"thumbnail_key" text,
	"expires_at" timestamp,
	"started_at" timestamp NOT NULL,
	"ended_at" timestamp,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"creator_id" text NOT NULL,
	"access_type" "meeting_access_type" DEFAULT 'open' NOT NULL,
	"waiting_room_enabled" boolean DEFAULT false NOT NULL,
	"recording_enabled" boolean DEFAULT false NOT NULL,
	"is_recording" boolean DEFAULT false NOT NULL,
	"is_locked" boolean DEFAULT false NOT NULL,
	"ai_transcript" text,
	"created_at" timestamp NOT NULL,
	"ended_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"sender_id" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"sender_id" text NOT NULL,
	"receiver_email" text NOT NULL,
	"receiver_id" text,
	"status" "contact_request_status" NOT NULL,
	"note" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"user_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hidden_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"user_id" text NOT NULL,
	"hidden_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meeting_analytics_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"date" timestamp NOT NULL,
	"total_meetings" integer DEFAULT 0 NOT NULL,
	"hosted_meetings" integer DEFAULT 0 NOT NULL,
	"attended_meetings" integer DEFAULT 0 NOT NULL,
	"scheduled_meetings" integer DEFAULT 0 NOT NULL,
	"total_duration" integer DEFAULT 0 NOT NULL,
	"average_duration" integer DEFAULT 0 NOT NULL,
	"total_participants" integer DEFAULT 0 NOT NULL,
	"average_participants" integer DEFAULT 0 NOT NULL,
	"unique_participants" integer DEFAULT 0 NOT NULL,
	"meetings_with_recording" integer DEFAULT 0 NOT NULL,
	"meetings_with_chat" integer DEFAULT 0 NOT NULL,
	"meetings_with_polls" integer DEFAULT 0 NOT NULL,
	"meetings_with_whiteboard" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meeting_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"title" text DEFAULT 'Meeting Notes' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL,
	"last_edited_by" text,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL,
	"type" text NOT NULL,
	"call_id" text,
	"contact_request_id" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "poll_options" (
	"id" text PRIMARY KEY NOT NULL,
	"poll_id" text NOT NULL,
	"text" text NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "poll_votes" (
	"id" text PRIMARY KEY NOT NULL,
	"poll_id" text NOT NULL,
	"option_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "polls" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"question" text NOT NULL,
	"allow_multiple_answers" boolean DEFAULT false NOT NULL,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"status" "poll_status" DEFAULT 'active' NOT NULL,
	"created_by" text NOT NULL,
	"closed_at" timestamp,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit_attempts" (
	"identifier" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	"join_code" text NOT NULL,
	"require_access_before_joining" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheduled_meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"scheduled_at" timestamp with time zone NOT NULL,
	"duration" integer DEFAULT 30 NOT NULL,
	"creator_id" text NOT NULL,
	"invitee_email" text NOT NULL,
	"invitee_id" text,
	"call_id" text,
	"email_sent" boolean DEFAULT false NOT NULL,
	"recurrence_pattern" "recurrence_pattern" DEFAULT 'none' NOT NULL,
	"recurrence_end_date" timestamp with time zone,
	"parent_meeting_id" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "synced_calendar_events" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"external_event_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"all_day" boolean DEFAULT false NOT NULL,
	"location" text,
	"meeting_url" text,
	"attendees" text,
	"scheduled_meeting_id" text,
	"call_id" text,
	"synced_at" timestamp NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean NOT NULL,
	"image" text,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"email_notifications" boolean DEFAULT true NOT NULL,
	"call_invite_notifications" boolean DEFAULT true NOT NULL,
	"contact_request_notifications" boolean DEFAULT true NOT NULL,
	"meeting_reminder_notifications" boolean DEFAULT true NOT NULL,
	"mute_on_join" boolean DEFAULT false NOT NULL,
	"video_off_on_join" boolean DEFAULT false NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	CONSTRAINT "user_settings_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp,
	"updated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "whiteboard_elements" (
	"id" text PRIMARY KEY NOT NULL,
	"whiteboard_id" text NOT NULL,
	"type" text NOT NULL,
	"data" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "whiteboards" (
	"id" text PRIMARY KEY NOT NULL,
	"call_id" text NOT NULL,
	"name" text DEFAULT 'Untitled Whiteboard' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generated_notes" ADD CONSTRAINT "ai_generated_notes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generated_notes" ADD CONSTRAINT "ai_generated_notes_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_generated_notes" ADD CONSTRAINT "ai_generated_notes_recording_id_call_recordings_id_fk" FOREIGN KEY ("recording_id") REFERENCES "public"."call_recordings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_note_shares" ADD CONSTRAINT "ai_note_shares_note_id_ai_generated_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."ai_generated_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_note_shares" ADD CONSTRAINT "ai_note_shares_shared_with_user_id_user_id_fk" FOREIGN KEY ("shared_with_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_note_shares" ADD CONSTRAINT "ai_note_shares_shared_by_user_id_user_id_fk" FOREIGN KEY ("shared_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_feedback" ADD CONSTRAINT "call_feedback_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_feedback" ADD CONSTRAINT "call_feedback_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_invitations" ADD CONSTRAINT "call_invitations_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_invitations" ADD CONSTRAINT "call_invitations_invitee_id_user_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_join_requests" ADD CONSTRAINT "call_join_requests_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_join_requests" ADD CONSTRAINT "call_join_requests_requester_id_user_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_participants" ADD CONSTRAINT "call_participants_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_participants" ADD CONSTRAINT "call_participants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_reactions" ADD CONSTRAINT "call_reactions_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_reactions" ADD CONSTRAINT "call_reactions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_recordings" ADD CONSTRAINT "call_recordings_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_recordings" ADD CONSTRAINT "call_recordings_recorder_id_user_id_fk" FOREIGN KEY ("recorder_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_creator_id_user_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_receiver_id_user_id_fk" FOREIGN KEY ("receiver_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_contact_id_user_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hidden_calls" ADD CONSTRAINT "hidden_calls_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hidden_calls" ADD CONSTRAINT "hidden_calls_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_analytics_snapshots" ADD CONSTRAINT "meeting_analytics_snapshots_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_notes" ADD CONSTRAINT "meeting_notes_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_notes" ADD CONSTRAINT "meeting_notes_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_notes" ADD CONSTRAINT "meeting_notes_last_edited_by_user_id_fk" FOREIGN KEY ("last_edited_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_contact_request_id_contact_requests_id_fk" FOREIGN KEY ("contact_request_id") REFERENCES "public"."contact_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_option_id_poll_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."poll_options"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polls" ADD CONSTRAINT "polls_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "polls" ADD CONSTRAINT "polls_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_meetings" ADD CONSTRAINT "scheduled_meetings_creator_id_user_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_meetings" ADD CONSTRAINT "scheduled_meetings_invitee_id_user_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_meetings" ADD CONSTRAINT "scheduled_meetings_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_meetings" ADD CONSTRAINT "scheduled_meetings_parent_meeting_id_scheduled_meetings_id_fk" FOREIGN KEY ("parent_meeting_id") REFERENCES "public"."scheduled_meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synced_calendar_events" ADD CONSTRAINT "synced_calendar_events_connection_id_calendar_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."calendar_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synced_calendar_events" ADD CONSTRAINT "synced_calendar_events_scheduled_meeting_id_scheduled_meetings_id_fk" FOREIGN KEY ("scheduled_meeting_id") REFERENCES "public"."scheduled_meetings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synced_calendar_events" ADD CONSTRAINT "synced_calendar_events_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboard_elements" ADD CONSTRAINT "whiteboard_elements_whiteboard_id_whiteboards_id_fk" FOREIGN KEY ("whiteboard_id") REFERENCES "public"."whiteboards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboard_elements" ADD CONSTRAINT "whiteboard_elements_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboards" ADD CONSTRAINT "whiteboards_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboards" ADD CONSTRAINT "whiteboards_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_generated_notes_user_id_idx" ON "ai_generated_notes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ai_generated_notes_call_id_idx" ON "ai_generated_notes" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "ai_generated_notes_recording_id_idx" ON "ai_generated_notes" USING btree ("recording_id");--> statement-breakpoint
CREATE INDEX "ai_generated_notes_created_at_idx" ON "ai_generated_notes" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_note_shares_note_id_idx" ON "ai_note_shares" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "ai_note_shares_shared_with_user_id_idx" ON "ai_note_shares" USING btree ("shared_with_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_note_shares_unique_idx" ON "ai_note_shares" USING btree ("note_id","shared_with_user_id");--> statement-breakpoint
CREATE INDEX "calendar_connections_user_id_idx" ON "calendar_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "calendar_connections_provider_idx" ON "calendar_connections" USING btree ("provider");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_connections_user_provider_unique_idx" ON "calendar_connections" USING btree ("user_id","provider");--> statement-breakpoint
CREATE INDEX "call_feedback_call_id_idx" ON "call_feedback" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_feedback_user_id_idx" ON "call_feedback" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "call_feedback_unique_idx" ON "call_feedback" USING btree ("call_id","user_id");--> statement-breakpoint
CREATE INDEX "call_invitations_call_id_idx" ON "call_invitations" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_invitations_invitee_id_idx" ON "call_invitations" USING btree ("invitee_id");--> statement-breakpoint
CREATE INDEX "call_join_requests_call_id_idx" ON "call_join_requests" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_join_requests_requester_id_idx" ON "call_join_requests" USING btree ("requester_id");--> statement-breakpoint
CREATE INDEX "call_participants_call_id_idx" ON "call_participants" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_participants_user_id_idx" ON "call_participants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "call_reactions_call_id_idx" ON "call_reactions" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_reactions_user_id_idx" ON "call_reactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "call_reactions_created_at_idx" ON "call_reactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "call_recordings_call_id_idx" ON "call_recordings" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "call_recordings_recorder_id_idx" ON "call_recordings" USING btree ("recorder_id");--> statement-breakpoint
CREATE INDEX "call_recordings_status_idx" ON "call_recordings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "call_recordings_expires_at_idx" ON "call_recordings" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "calls_creator_id_idx" ON "calls" USING btree ("creator_id");--> statement-breakpoint
CREATE INDEX "chat_messages_call_id_idx" ON "chat_messages" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "chat_messages_sender_id_idx" ON "chat_messages" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "chat_messages_created_at_idx" ON "chat_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "contact_requests_sender_id_idx" ON "contact_requests" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "contact_requests_receiver_email_idx" ON "contact_requests" USING btree ("receiver_email");--> statement-breakpoint
CREATE INDEX "contact_requests_receiver_id_idx" ON "contact_requests" USING btree ("receiver_id");--> statement-breakpoint
CREATE INDEX "contacts_user_id_idx" ON "contacts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contacts_contact_id_idx" ON "contacts" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "hidden_calls_call_id_idx" ON "hidden_calls" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "hidden_calls_user_id_idx" ON "hidden_calls" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hidden_calls_call_user_unique_idx" ON "hidden_calls" USING btree ("call_id","user_id");--> statement-breakpoint
CREATE INDEX "meeting_analytics_snapshots_user_id_idx" ON "meeting_analytics_snapshots" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "meeting_analytics_snapshots_date_idx" ON "meeting_analytics_snapshots" USING btree ("date");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_analytics_snapshots_unique_idx" ON "meeting_analytics_snapshots" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "meeting_notes_call_id_idx" ON "meeting_notes" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "meeting_notes_created_by_idx" ON "meeting_notes" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "poll_options_poll_id_idx" ON "poll_options" USING btree ("poll_id");--> statement-breakpoint
CREATE INDEX "poll_votes_poll_id_idx" ON "poll_votes" USING btree ("poll_id");--> statement-breakpoint
CREATE INDEX "poll_votes_option_id_idx" ON "poll_votes" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "poll_votes_user_id_idx" ON "poll_votes" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "poll_votes_unique_idx" ON "poll_votes" USING btree ("poll_id","option_id","user_id");--> statement-breakpoint
CREATE INDEX "polls_call_id_idx" ON "polls" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "polls_created_by_idx" ON "polls" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "polls_status_idx" ON "polls" USING btree ("status");--> statement-breakpoint
CREATE INDEX "scheduled_meetings_creator_id_idx" ON "scheduled_meetings" USING btree ("creator_id");--> statement-breakpoint
CREATE INDEX "scheduled_meetings_invitee_id_idx" ON "scheduled_meetings" USING btree ("invitee_id");--> statement-breakpoint
CREATE INDEX "scheduled_meetings_scheduled_at_idx" ON "scheduled_meetings" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "scheduled_meetings_parent_meeting_id_idx" ON "scheduled_meetings" USING btree ("parent_meeting_id");--> statement-breakpoint
CREATE INDEX "synced_calendar_events_connection_id_idx" ON "synced_calendar_events" USING btree ("connection_id");--> statement-breakpoint
CREATE INDEX "synced_calendar_events_external_event_id_idx" ON "synced_calendar_events" USING btree ("external_event_id");--> statement-breakpoint
CREATE INDEX "synced_calendar_events_start_time_idx" ON "synced_calendar_events" USING btree ("start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "synced_calendar_events_unique_idx" ON "synced_calendar_events" USING btree ("connection_id","external_event_id");--> statement-breakpoint
CREATE INDEX "whiteboard_elements_whiteboard_id_idx" ON "whiteboard_elements" USING btree ("whiteboard_id");--> statement-breakpoint
CREATE INDEX "whiteboards_call_id_idx" ON "whiteboards" USING btree ("call_id");--> statement-breakpoint
CREATE INDEX "whiteboards_created_by_idx" ON "whiteboards" USING btree ("created_by");