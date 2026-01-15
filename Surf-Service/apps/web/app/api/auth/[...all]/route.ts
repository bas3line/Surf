import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1284";

function fixCookieForLocalhost(cookie: string): string {
  // Remove domain attribute so cookie applies to current host
  let fixed = cookie.replace(/;\s*domain=[^;]*/gi, "");
  // Remove Secure flag for localhost (not https)
  fixed = fixed.replace(/;\s*secure/gi, "");
  // Change SameSite=None to Lax for localhost (None requires Secure)
  fixed = fixed.replace(/samesite=none/gi, "SameSite=Lax");
  // Remove __Secure- prefix since we removed the Secure flag
  // Browsers reject __Secure- cookies without Secure attribute
  fixed = fixed.replace(/__Secure-/g, "");
  return fixed;
}

function fixCookieForProduction(cookie: string, hostname: string): string {
  // For staging: frontend=staging.surf.live, backend=api.staging.surf.live
  // api.staging.surf.live is a subdomain of staging.surf.live
  // So cookie domain should be .staging.surf.live

  // For production: frontend=surf.live, backend=api.surf.live
  // Cookie domain should be .surf.live

  const parts = hostname.split('.');
  let cookieDomain: string;

  if (hostname.startsWith('staging.')) {
    // staging.surf.live -> .staging.surf.live
    cookieDomain = `.${hostname}`;
  } else {
    // surf.live -> .surf.live
    cookieDomain = `.${parts.slice(-2).join('.')}`;
  }

  // Replace the domain in the cookie with the correct one
  let fixed = cookie.replace(/;\s*domain=[^;]*/gi, `; Domain=${cookieDomain}`);

  return fixed;
}

async function handler(req: NextRequest) {
  const url = new URL(req.url);
  const path = url.pathname.replace("/api/auth", "");
  const targetUrl = `${BACKEND_URL}/api/auth${path}${url.search}`;

  console.log("[Auth Proxy] Proxying request to:", targetUrl);

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "host") {
      headers.set(key, value);
    }
  });

  try {
    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== "GET" && req.method !== "HEAD" ? await req.text() : undefined,
      redirect: "manual", // Don't follow redirects, we'll handle them
    });

    console.log("[Auth Proxy] Response status:", response.status);

    // Check actual hostname from x-forwarded-host or host header
    const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
    const isLocalhost = forwardedHost.includes("localhost") || forwardedHost.includes("127.0.0.1");
    const frontendOrigin = isLocalhost ? `http://${forwardedHost}` : `https://${forwardedHost}`;

    // Handle redirects - rewrite backend URLs to frontend URLs
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      console.log("[Auth Proxy] Redirect location:", location);
      
      if (location) {
        // Rewrite backend URL to frontend URL
        let newLocation = location;
        if (location.startsWith(BACKEND_URL)) {
          newLocation = location.replace(BACKEND_URL, frontendOrigin);
        } else if (location.startsWith("/")) {
          // Relative URL, keep as is
          newLocation = location;
        }

        console.log("[Auth Proxy] Rewritten location:", newLocation);

        const redirectResponse = new NextResponse(null, {
          status: response.status,
          headers: {
            Location: newLocation,
          },
        });

        // Copy cookies from the redirect response
        const cookies = response.headers.getSetCookie();
        cookies.forEach((cookie) => {
          let fixedCookie: string;
          if (isLocalhost) {
            fixedCookie = fixCookieForLocalhost(cookie);
          } else {
            fixedCookie = fixCookieForProduction(cookie, forwardedHost);
          }
          redirectResponse.headers.append("Set-Cookie", fixedCookie);
        });

        return redirectResponse;
      }
    }

    const body = await response.text();

    // Create response with the body
    const nextResponse = new NextResponse(body, {
      status: response.status,
    });

    // Copy all headers except Set-Cookie
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") {
        nextResponse.headers.set(key, value);
      }
    });

    // Handle Set-Cookie headers separately and fix for localhost
    const cookies = response.headers.getSetCookie();

    cookies.forEach((cookie) => {
      let fixedCookie: string;
      if (isLocalhost) {
        fixedCookie = fixCookieForLocalhost(cookie);
      } else {
        fixedCookie = fixCookieForProduction(cookie, forwardedHost);
      }
      nextResponse.headers.append("Set-Cookie", fixedCookie);
    });

    return nextResponse;
  } catch (error) {
    console.error("[Auth Proxy] Error:", error);
    return NextResponse.json({ error: "Auth proxy error" }, { status: 500 });
  }
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
export const PATCH = handler;
