import { createAuthClient } from "better-auth/react";

// Use relative path for same-origin requests (via Next.js API proxy)
// This avoids cross-origin cookie issues in local development
export const authClient: ReturnType<typeof createAuthClient> = createAuthClient({
  baseURL: typeof window !== "undefined" ? window.location.origin : "",
  basePath: "/api/auth",
  fetchOptions: {
    credentials: "include",
  },
});
