import { zValidator } from "@hono/zod-validator";
import { createRoomSchema } from "@/validators";
import { Hono } from "hono";
import type { ReqVariables } from "../../index.js";
import { roomService } from "../../services/room/room.service.js";

const roomRouter = new Hono<{ Variables: ReqVariables }>();

/**
 * POST /create - Create a new room
 */
roomRouter.post(
  "/create",
  zValidator("json", createRoomSchema),
  async (c) => {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    try {
      const { name } = await c.req.json();
      const result = await roomService.createRoom(name);

      return c.json(result);
    } catch (err) {
      console.error("[POST /room/create] Error:", err);
      return c.json(
        {
          success: false,
          message: "Unexpected error occurred.",
        },
        500
      );
    }
  }
);

export default roomRouter;
