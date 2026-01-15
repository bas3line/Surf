import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { contactService } from "../../services/contact/contact.service.js";

const contactsRoutes = new Hono<{ Variables: ReqVariables }>();

const inviteSchema = z.object({
  receiverEmail: z.string().email("Invalid email format"),
});

const requestIdSchema = z.object({
  id: z.string().cuid2("Invalid request ID format"),
});

/**
 * POST /invite - Send contact invitation
 */
contactsRoutes.post("/invite", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = inviteSchema.safeParse(body);

    if (!result.success) {
      return c.json(
        { message: result.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const { receiverEmail } = result.data;
    const response = await contactService.sendInvitation({
      senderId: user.id,
      receiverEmail,
      senderEmail: user.email,
      senderName: user.name,
    });

    return c.json(response, 201);
  } catch (err) {
    console.error("[POST /invite] Error:", err);
    const message = err instanceof Error ? err.message : "An unexpected error occurred.";
    const statusCode = err instanceof Error && err.message.includes("already") ? 409 : 500;
    return c.json({ message }, statusCode);
  }
});

/**
 * GET /requests - Get pending contact requests
 */
contactsRoutes.get("/requests", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const requests = await contactService.getPendingRequests(user.id);
    return c.json({ requests });
  } catch (err) {
    console.error("[GET /requests] Error:", err);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * PATCH /requests/:id/accept - Accept contact request
 */
contactsRoutes.patch("/requests/:id/accept", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const { id: requestId } = requestIdSchema.parse(c.req.param());
    const result = await contactService.acceptRequest(requestId, user.id);
    return c.json(result);
  } catch (err) {
    console.error("[PATCH /requests/:id/accept] Error:", err);
    const message = err instanceof Error ? err.message : "An unexpected error occurred.";
    const statusCode = err instanceof Error && message.includes("not found") ? 404 : 500;
    return c.json({ message }, statusCode);
  }
});

/**
 * PATCH /requests/:id/reject - Reject contact request
 */
contactsRoutes.patch("/requests/:id/reject", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const { id: requestId } = requestIdSchema.parse(c.req.param());
    const result = await contactService.rejectRequest(requestId, user.id);
    return c.json(result);
  } catch (err) {
    console.error("[PATCH /requests/:id/reject] Error:", err);
    const message = err instanceof Error ? err.message : "An unexpected error occurred.";
    const statusCode = err instanceof Error && message.includes("not found") ? 404 : 500;
    return c.json({ message }, statusCode);
  }
});

/**
 * GET / - Get all contacts
 */
contactsRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const contacts = await contactService.getContacts(user.id);
    return c.json({ contacts });
  } catch (err) {
    console.error("[GET /] Error:", err);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

/**
 * DELETE /:id - Delete contact
 */
contactsRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const contactId = c.req.param("id");

  try {
    const result = await contactService.deleteContact(user.id, contactId);
    return c.json(result);
  } catch (err) {
    console.error("[DELETE /:id] Error:", err);
    return c.json({ message: "An unexpected error occurred." }, 500);
  }
});

export default contactsRoutes;
