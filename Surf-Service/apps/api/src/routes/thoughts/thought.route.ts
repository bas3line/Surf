import { Hono } from "hono";
import { z } from "zod";
import type { ReqVariables } from "../../index.js";
import { thoughtService } from "../../services/thought/thought.service.js";

const thoughtsRoutes = new Hono<{ Variables: ReqVariables }>();

const createThoughtSchema = z.object({
  description: z.string().min(1, "Description is required"),
  type: z.enum(["thoughts", "bug", "feature", "improvement", "other"]),
});

/**
 * POST /create - Submit feedback/thought
 */
thoughtsRoutes.post("/create", async (c) => {
  const user = c.get("user");
  if (!user || !user.id) {
    return c.json({ message: "Unauthorized" }, 401);
  }

  try {
    const body = await c.req.json();
    const result = createThoughtSchema.safeParse(body);
    if (!result.success) {
      return c.json(
        { message: result.error.errors[0]?.message || "Invalid input" },
        400
      );
    }

    const { description, type } = result.data;
    const response = await thoughtService.createThought({
      description,
      type,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    });

    return c.json(response);
  } catch (err) {
    console.error("[POST /create] Error:", err);
    return c.json({ message: "An unexpected error occurred" }, 500);
  }
});

export default thoughtsRoutes;
