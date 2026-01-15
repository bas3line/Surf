/**
 * Development Seeders
 * Seed data for development environment
 */

import type { Seeder } from "./types.js";
import { createDataGenerator } from "./generators.js";

const gen = createDataGenerator(12345); // Fixed seed for reproducible data

/**
 * Users seeder
 */
export const usersSeeder: Seeder = {
  name: "users",
  order: 10,
  async run(ctx) {
    if (ctx.isProd) {
      ctx.log("Skipping users seeder in production");
      return;
    }

    // Create test users
    const users = [
      {
        id: gen.uuid(),
        name: "Admin User",
        email: "admin@example.com",
        email_verified: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: gen.uuid(),
        name: "Test User",
        email: "test@example.com",
        email_verified: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: gen.uuid(),
        name: "Demo User",
        email: "demo@example.com",
        email_verified: false,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];

    // Generate additional random users
    for (let i = 0; i < 10; i++) {
      users.push({
        id: gen.uuid(),
        name: gen.name(),
        email: gen.email(),
        email_verified: gen.boolean(),
        created_at: gen.date(),
        updated_at: new Date(),
      });
    }

    await ctx.insertMany("user", users);
    ctx.log(`Created ${users.length} users`);
  },
  async cleanup(ctx) {
    await ctx.truncate("user", true);
    ctx.log("Cleaned up users");
  },
};

/**
 * Calls seeder
 */
export const callsSeeder: Seeder = {
  name: "calls",
  order: 20,
  async run(ctx) {
    if (ctx.isProd) {
      ctx.log("Skipping calls seeder in production");
      return;
    }

    // Get existing users
    const users = await ctx.sql<{ id: string }>("SELECT id FROM \"user\" LIMIT 5");
    if (users.length === 0) {
      ctx.log("No users found, skipping calls seeder");
      return;
    }

    const generateCallId = () => {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      let result = "";
      for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return result;
    };

    const calls = [];
    for (let i = 0; i < 20; i++) {
      const creator = gen.pick(users);
      const createdAt = gen.date(new Date(2024, 0, 1), new Date());
      const hasEnded = gen.boolean();

      calls.push({
        id: generateCallId(),
        name: `${gen.sentence(3).replace(".", "")} Meeting`,
        creator_id: creator.id,
        access_type: gen.pick(["open", "request"]),
        waiting_room_enabled: gen.boolean(),
        recording_enabled: gen.boolean(),
        is_recording: false,
        is_locked: false,
        created_at: createdAt,
        ended_at: hasEnded ? new Date(createdAt.getTime() + gen.number(15, 120) * 60000) : null,
      });
    }

    await ctx.insertMany("calls", calls);
    ctx.log(`Created ${calls.length} calls`);
  },
  async cleanup(ctx) {
    await ctx.truncate("calls", true);
    ctx.log("Cleaned up calls");
  },
};

/**
 * Contacts seeder
 */
export const contactsSeeder: Seeder = {
  name: "contacts",
  order: 30,
  async run(ctx) {
    if (ctx.isProd) {
      ctx.log("Skipping contacts seeder in production");
      return;
    }

    // Get existing users
    const users = await ctx.sql<{ id: string }>("SELECT id FROM \"user\"");
    if (users.length < 2) {
      ctx.log("Not enough users, skipping contacts seeder");
      return;
    }

    const contacts = [];
    const added = new Set<string>();

    // Create random contact relationships
    for (let i = 0; i < Math.min(30, users.length * 2); i++) {
      const user = gen.pick(users);
      const contact = gen.pick(users);

      if (user.id === contact.id) continue;

      const key = `${user.id}:${contact.id}`;
      if (added.has(key)) continue;
      added.add(key);

      contacts.push({
        user_id: user.id,
        contact_id: contact.id,
        created_at: gen.date(),
      });
    }

    if (contacts.length > 0) {
      await ctx.insertMany("contacts", contacts);
      ctx.log(`Created ${contacts.length} contacts`);
    }
  },
  async cleanup(ctx) {
    await ctx.truncate("contacts", true);
    ctx.log("Cleaned up contacts");
  },
};

/**
 * Scheduled meetings seeder
 */
export const scheduledMeetingsSeeder: Seeder = {
  name: "scheduled_meetings",
  order: 40,
  async run(ctx) {
    if (ctx.isProd) {
      ctx.log("Skipping scheduled meetings seeder in production");
      return;
    }

    // Get existing users
    const users = await ctx.sql<{ id: string; email: string }>(
      "SELECT id, email FROM \"user\" LIMIT 10"
    );
    if (users.length < 2) {
      ctx.log("Not enough users, skipping scheduled meetings seeder");
      return;
    }

    const meetings = [];
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);

    for (let i = 0; i < 15; i++) {
      const creator = gen.pick(users);
      const invitee = gen.pick(users.filter((u) => u.id !== creator.id));

      const scheduledAt = gen.date(new Date(), futureDate);

      meetings.push({
        id: gen.uuid(),
        title: `${gen.sentence(3).replace(".", "")}`,
        description: gen.paragraph(2),
        scheduled_at: scheduledAt,
        duration: gen.pick([15, 30, 45, 60]),
        creator_id: creator.id,
        invitee_email: invitee?.email ?? gen.email(),
        invitee_id: invitee?.id ?? null,
        email_sent: gen.boolean(),
        recurrence_pattern: gen.pick(["none", "none", "none", "daily", "weekly"]),
        created_at: new Date(),
      });
    }

    await ctx.insertMany("scheduled_meetings", meetings);
    ctx.log(`Created ${meetings.length} scheduled meetings`);
  },
  async cleanup(ctx) {
    await ctx.truncate("scheduled_meetings", true);
    ctx.log("Cleaned up scheduled meetings");
  },
};

/**
 * User settings seeder
 */
export const userSettingsSeeder: Seeder = {
  name: "user_settings",
  order: 50,
  async run(ctx) {
    if (ctx.isProd) {
      ctx.log("Skipping user settings seeder in production");
      return;
    }

    // Get existing users
    const users = await ctx.sql<{ id: string }>("SELECT id FROM \"user\"");

    const settings = users.map((user) => ({
      id: gen.uuid(),
      user_id: user.id,
      email_notifications: gen.boolean(),
      call_invite_notifications: true,
      contact_request_notifications: true,
      meeting_reminder_notifications: gen.boolean(),
      mute_on_join: gen.boolean(),
      video_off_on_join: gen.boolean(),
      created_at: new Date(),
      updated_at: new Date(),
    }));

    if (settings.length > 0) {
      await ctx.insertMany("user_settings", settings);
      ctx.log(`Created ${settings.length} user settings`);
    }
  },
  async cleanup(ctx) {
    await ctx.truncate("user_settings", true);
    ctx.log("Cleaned up user settings");
  },
};

/**
 * All development seeders
 */
export const developmentSeeders: Seeder[] = [
  usersSeeder,
  callsSeeder,
  contactsSeeder,
  scheduledMeetingsSeeder,
  userSettingsSeeder,
];
