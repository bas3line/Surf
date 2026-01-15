/**
 * Admin Routes
 * Administrative endpoints for system management
 */

import { Hono } from "hono";
import type { ReqVariables } from "../../index.js";
import cacheRouter from "./cache.route.js";

const adminRouter = new Hono<{ Variables: ReqVariables }>();

// Mount admin sub-routes
adminRouter.route("/cache", cacheRouter);

export default adminRouter;
