import { db } from "@surf/db";
import schema from "@surf/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

const RESEND_API_URL = "https://api.resend.com/emails";

async function sendEmail(to: string, subject: string, html: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const fromAddress = process.env.EMAIL_FROM || "noreply@mail.meet.surf";

  if (!apiKey) {
    console.error("[Auth] RESEND_API_KEY not configured");
    return;
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    const responseText = await response.text();
    if (!response.ok) {
      console.error("[Auth] Failed to send email:", responseText);
    } else {
      console.log("[Auth] Email sent successfully to:", to);
      console.log("[Auth] Resend response:", responseText);
    }
  } catch (error) {
    console.error("[Auth] Error sending email:", error);
  }
}

if (!process.env.FRONTEND_URL || !process.env.BACKEND_URL) {
  throw new Error(
    "Missing environment variables. FRONTEND_URL or BACKEND_URL is not defined"
  );
}

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error(
    "Missing BETTER_AUTH_SECRET in environment variables. Please set it in your .env file."
  );
}

const isLocalhost = process.env.BACKEND_URL?.includes("localhost") || process.env.NODE_ENV === "development";

// Cookie domain for cross-subdomain sharing:
// - staging.surf.live <-> api.staging.surf.live needs .staging.surf.live
// - surf.live <-> api.surf.live needs .surf.live
const getCookieDomain = () => {
  if (process.env.COOKIE_DOMAIN) return process.env.COOKIE_DOMAIN;
  if (!process.env.FRONTEND_URL) return ".surf.live";

  try {
    const url = new URL(process.env.FRONTEND_URL);
    const hostname = url.hostname;

    if (hostname.startsWith("staging.")) {
      return ".staging.surf.live";
    }
    return ".surf.live";
  } catch {
    return ".surf.live";
  }
};

const cookieDomain = getCookieDomain();

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.AUTH_URL || process.env.BACKEND_URL,
  basePath: "/api/auth",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      ...schema,
    },
  }),

  trustedOrigins: [
    process.env.FRONTEND_URL,
    process.env.BACKEND_URL,
    "https://surf.live",
    "https://api.surf.live",
    "https://staging.surf.live",
    "https://api.staging.surf.live",
    "https://staging.meet.surf.live",
    "https://api.staging.meet.surf.live",
    // Only include localhost in development
    ...(isLocalhost ? ["http://localhost:3000", "http://localhost:1284"] : []),
  ],

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
      console.log(`[Auth] Sending password reset email to ${user.email}`);
      await sendEmail(
        user.email,
        "Reset Your Password - Surf Meet",
        `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #000; color: #fff; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; font-size: 24px;">Reset Your Password</h1>
            </div>
            <div style="padding: 24px; background: #f9f9f9; border-radius: 0 0 8px 8px;">
              <p>You requested to reset your password for your Surf Meet account.</p>
              <p>Click the button below to reset your password:</p>
              <p style="text-align: center; margin: 30px 0;">
                <a href="${url}" style="display: inline-block; padding: 14px 28px; background: #000; color: #fff; text-decoration: none; border-radius: 6px; font-weight: bold;">
                  Reset Password
                </a>
              </p>
              <p style="color: #666; font-size: 14px;">Or copy this link: ${url}</p>
              <p style="color: #666; font-size: 14px;">If you didn't request this, you can safely ignore this email.</p>
            </div>
          </div>
        `,
        `Reset your password for Surf Meet: ${url}`
      );
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      scope: [
        "https://www.googleapis.com/auth/userinfo.profile",
        "https://www.googleapis.com/auth/userinfo.email",
      ],
      accessType: "offline",
      prompt: "consent",
    },
  },

  advanced: {
    useSecureCookies: !isLocalhost,
    crossSubDomainCookies: isLocalhost
      ? { enabled: false }
      : {
          enabled: true,
          domain: cookieDomain,
        },
    defaultCookieAttributes: isLocalhost
      ? {
          sameSite: "lax" as const,
          secure: false,
          httpOnly: true,
          path: "/",
        }
      : {
          sameSite: "none" as const,
          secure: true,
          httpOnly: true,
          path: "/",
        },
  },
  session: {
    // Enable automatic cleanup of expired sessions
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // Update session if older than 1 day
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
      // Rewrite URL to use frontend verify-email page
      const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
      
      // Extract token and callback from the original URL
      const originalUrl = new URL(url);
      const token = originalUrl.searchParams.get("token") || "";
      const callbackURL = originalUrl.searchParams.get("callbackURL") || "/app";
      
      // Build the frontend verify-email page URL
      const verifyUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(callbackURL)}`;

      console.log(`[Auth] Sending verification email to ${user.email}`);
      console.log(`[Auth] Verification URL: ${verifyUrl}`);

      await sendEmail(
        user.email,
        "Verify Your Email - Surf Meet",
        `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #000; color: #fff; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; font-size: 24px;">Verify Your Email</h1>
            </div>
            <div style="padding: 24px; background: #f9f9f9; border-radius: 0 0 8px 8px;">
              <p>Welcome to Surf Meet! Please verify your email address to get started.</p>
              <p>Click the button below to verify your email:</p>
              <p style="text-align: center; margin: 30px 0;">
                <a href="${verifyUrl}" style="display: inline-block; padding: 14px 28px; background: #000; color: #fff; text-decoration: none; border-radius: 6px; font-weight: bold;">
                  Verify Email
                </a>
              </p>
              <p style="color: #666; font-size: 14px;">Or copy this link: ${verifyUrl}</p>
              <p style="color: #666; font-size: 14px;">If you didn't create an account, you can safely ignore this email.</p>
            </div>
          </div>
        `,
        `Verify your email for Surf Meet: ${verifyUrl}`
      );
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 3600, // 1 hour
  },
});

export type Session = typeof auth.$Infer.Session;
