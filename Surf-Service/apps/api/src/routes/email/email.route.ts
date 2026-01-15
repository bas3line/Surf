import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { emailService } from "../../services/email/email.service.js";

const emailRoutes = new Hono<{ Variables: ReqVariables }>();

const contactInviteSchema = z.object({
  to: z.string().email(),
  senderName: z.string().min(1),
});

const callInviteSchema = z.object({
  to: z.string().email(),
  callId: z.string().min(1),
  callName: z.string().min(1),
  inviterName: z.string().min(1),
});

const meetingInviteSchema = z.object({
  to: z.string().email(),
  title: z.string().min(1),
  description: z.string().optional(),
  formattedDate: z.string().min(1),
  formattedTime: z.string().min(1),
  duration: z.string().min(1),
  creatorName: z.string().min(1),
  meetingLink: z.string().url(),
});

const contactFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  company: z.string().optional(),
  subject: z.string().min(1, "Subject is required"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

emailRoutes.post("/contact-invite", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = contactInviteSchema.safeParse(body);

    if (!result.success) {
      return c.json({ error: result.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const { to, senderName } = result.data;
    const emailResult = await emailService.sendContactInvitation(to, senderName, user.id);

    if (!emailResult.success) {
      return c.json({ error: emailResult.error }, 500);
    }

    return c.json({ success: true, id: emailResult.id });
  } catch (err) {
    console.error("[POST /email/contact-invite] Error:", err);
    return c.json({ error: "An unexpected error occurred" }, 500);
  }
});

emailRoutes.post("/call-invite", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = callInviteSchema.safeParse(body);

    if (!result.success) {
      return c.json({ error: result.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const { to, callId, callName, inviterName } = result.data;
    const emailResult = await emailService.sendCallInvitation(to, callId, callName, inviterName, user.id);

    if (!emailResult.success) {
      return c.json({ error: emailResult.error }, 500);
    }

    return c.json({ success: true, id: emailResult.id });
  } catch (err) {
    console.error("[POST /email/call-invite] Error:", err);
    return c.json({ error: "An unexpected error occurred" }, 500);
  }
});

emailRoutes.post("/meeting-invite", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = meetingInviteSchema.safeParse(body);

    if (!result.success) {
      return c.json({ error: result.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const emailResult = await emailService.sendMeetingInvitation({
      ...result.data,
      userId: user.id,
    });

    if (!emailResult.success) {
      return c.json({ error: emailResult.error }, 500);
    }

    return c.json({ success: true, id: emailResult.id });
  } catch (err) {
    console.error("[POST /email/meeting-invite] Error:", err);
    return c.json({ error: "An unexpected error occurred" }, 500);
  }
});

// Public endpoint - no auth required
emailRoutes.post("/contact-form", async (c) => {
  try {
    const body = await c.req.json();
    const result = contactFormSchema.safeParse(body);

    if (!result.success) {
      return c.json({ error: result.error.errors[0]?.message || "Invalid input" }, 400);
    }

    const emailResult = await emailService.sendContactFormMessage(result.data);

    if (!emailResult.success) {
      return c.json({ error: emailResult.error }, 500);
    }

    return c.json({ success: true, message: "Message sent successfully" });
  } catch (err) {
    console.error("[POST /email/contact-form] Error:", err);
    return c.json({ error: "An unexpected error occurred" }, 500);
  }
});

export default emailRoutes;
