import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// Protected routes require authentication
const protectedRoutes: string[] = ["/app"];

// Public routes that don't require authentication
const publicRoutes = new Set([
  "/",
  "/home",
  "/login",
  "/signup",
  "/roadmap",
  "/contributors",
  "/about",
  "/contact",
  "/pricing",
  "/privacy",
  "/terms",
  "/security",
  "/verify-email",
  "/verify-email/callback",
]);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check both secure and non-secure cookie names
  // Better Auth uses signed cookies, so we need to check for the base name
  const sessionToken = request.cookies.get("__Secure-better-auth.session_token")
    || request.cookies.get("better-auth.session_token")
    // Also check for session_data cookie which is used for cookie caching
    || request.cookies.get("__Secure-better-auth.session_data")
    || request.cookies.get("better-auth.session_data");

  // Root path: redirect based on session
  if (pathname === "/") {
    if (sessionToken) {
      return NextResponse.redirect(new URL("/app", request.url));
    }
    return NextResponse.redirect(new URL("/home", request.url));
  }

  // If logged in and trying to access login/signup, redirect to app
  if (sessionToken && (pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  // Allow public routes without authentication check
  if (publicRoutes.has(pathname)) {
    return NextResponse.next();
  }

  // Check if this is a protected route
  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  // If no session and accessing protected route, redirect to login
  if (!sessionToken) {
    const loginUrl = new URL("/login", request.url);
    // Add callback URL to redirect back after login
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
