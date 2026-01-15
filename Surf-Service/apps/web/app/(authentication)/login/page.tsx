"use client";

import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { authClient } from "@surf/auth/auth-client";
import { Suspense, useState, useEffect, useRef } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { Icons } from "@surf/ui/components/icons";

/**
 * Validates callback URL to prevent open redirect attacks
 * Only allows relative URLs or same-origin URLs
 */
function validateCallbackUrl(url: string): string {
  // Allow relative URLs starting with /
  if (url.startsWith("/") && !url.startsWith("//")) {
    return url;
  }

  // Reject anything else (external URLs, protocol-relative URLs, etc.)
  return "/app";
}

function LoginForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [showVerificationPrompt, setShowVerificationPrompt] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<NodeJS.Timeout | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallbackUrl = searchParams.get("callbackUrl") || "/app";
  const callbackUrl = validateCallbackUrl(rawCallbackUrl);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  const startCooldown = () => {
    setResendCooldown(60);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || isResending) return;

    setIsResending(true);
    try {
      const response = await fetch("/api/auth/send-verification-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: formData.email,
          callbackURL: callbackUrl,
        }),
      });

      if (response.ok) {
        alertToast.success("Verification email sent! Check your inbox.");
        startCooldown();
      } else {
        const data = await response.json();
        alertToast.error(data.message || "Failed to send verification email");
      }
    } catch (error) {
      alertToast.error("Failed to send verification email");
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setShowVerificationPrompt(false);

    try {
      const { data, error } = await authClient.signIn.email({
        email: formData.email,
        password: formData.password,
      });

      if (error) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          setShowVerificationPrompt(true);
          alertToast.error("Please verify your email before signing in");
        } else {
          alertToast.error(error.message || "Invalid email or password");
        }
        return;
      }

      if (data) {
        alertToast.success("Signed in successfully!");
        router.push(callbackUrl);
        router.refresh();
      }
    } catch (error: any) {
      alertToast.error(error?.message || "An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const frontendUrl = process.env.NEXT_PUBLIC_CALLBACK_URL?.replace('/app', '') || window.location.origin;
      await authClient.signIn.social({
        provider: "google",
        callbackURL: `${frontendUrl}${callbackUrl}`,
      });
    } catch (error: any) {
      alertToast.error(error?.message || "Failed to sign in with Google");
    }
  };

  return (
    <div className="flex min-h-screen w-screen items-center justify-center bg-background p-4">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-md flex-col items-center justify-center gap-3 sm:gap-4 rounded-xl border border-border bg-card px-6 py-8 sm:px-10 sm:py-12 shadow-xl"
      >
        {/* Logo */}
        <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-xl border border-border bg-muted">
          <Image src="/logo.avif" alt="Surf" width={32} height={32} className="sm:w-10 sm:h-10" />
        </div>

        {/* Title */}
        <div className="flex flex-col items-center justify-center gap-2">
          <h1 className="text-lg sm:text-xl font-bold text-foreground">
            Login to your Account
          </h1>
          <p className="max-w-[90%] sm:max-w-[80%] text-center text-xs leading-tight text-muted-foreground">
            Get started with our app, just login to your account and enjoy the experience.
          </p>
        </div>

        {/* Email Input */}
        <div className="relative flex w-full flex-col gap-1">
          <label htmlFor="email" className="text-xs font-semibold text-muted-foreground">
            Email
          </label>
          <div className="relative">
            <svg
              fill="none"
              viewBox="0 0 24 24"
              height={20}
              width={20}
              xmlns="http://www.w3.org/2000/svg"
              className="absolute left-3 top-2.5 z-10 text-muted-foreground"
            >
              <path
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="1.5"
                stroke="currentColor"
                d="M7 8.5L9.94202 10.2394C11.6572 11.2535 12.3428 11.2535 14.058 10.2394L17 8.5"
              />
              <path
                strokeLinejoin="round"
                strokeWidth="1.5"
                stroke="currentColor"
                d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"
              />
            </svg>
            <Input
              id="email"
              type="email"
              placeholder="name@mail.com"
              value={formData.email}
              onChange={(e) =>
                setFormData({ ...formData, email: e.target.value })
              }
              required
              disabled={isLoading}
              className="h-10 rounded-lg border border-border bg-muted/50 pl-10 text-foreground placeholder:text-muted-foreground transition-all focus:border-primary focus:bg-muted"
            />
          </div>
        </div>

        {/* Password Input */}
        <div className="relative flex w-full flex-col gap-1">
          <label htmlFor="password" className="text-xs font-semibold text-muted-foreground">
            Password
          </label>
          <div className="relative">
            <svg
              fill="none"
              viewBox="0 0 24 24"
              height={20}
              width={20}
              xmlns="http://www.w3.org/2000/svg"
              className="absolute left-3 top-2.5 z-10 text-muted-foreground"
            >
              <path
                strokeLinecap="round"
                strokeWidth="1.5"
                stroke="currentColor"
                d="M18 11.0041C17.4166 9.91704 16.273 9.15775 14.9519 9.0993C13.477 9.03404 11.9788 9 10.329 9C8.67911 9 7.18091 9.03404 5.70604 9.0993C3.95328 9.17685 2.51295 10.4881 2.27882 12.1618C2.12602 13.2541 2 14.3734 2 15.5134C2 16.6534 2.12602 17.7727 2.27882 18.865C2.51295 20.5387 3.95328 21.8499 5.70604 21.9275C6.42013 21.9591 7.26041 21.9834 8 22"
              />
              <path
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="1.5"
                stroke="currentColor"
                d="M6 9V6.5C6 4.01472 8.01472 2 10.5 2C12.9853 2 15 4.01472 15 6.5V9"
              />
              <path
                fill="currentColor"
                d="M21.2046 15.1045L20.6242 15.6956V15.6956L21.2046 15.1045ZM21.4196 16.4767C21.7461 16.7972 22.2706 16.7924 22.5911 16.466C22.9116 16.1395 22.9068 15.615 22.5804 15.2945L21.4196 16.4767ZM18.0228 15.1045L17.4424 14.5134V14.5134L18.0228 15.1045ZM18.2379 18.0387C18.5643 18.3593 19.0888 18.3545 19.4094 18.028C19.7299 17.7016 19.7251 17.1771 19.3987 16.8565L18.2379 18.0387ZM14.2603 20.7619C13.7039 21.3082 12.7957 21.3082 12.2394 20.7619L11.0786 21.9441C12.2794 23.1232 14.2202 23.1232 15.4211 21.9441L14.2603 20.7619ZM12.2394 20.7619C11.6914 20.2239 11.6914 19.358 12.2394 18.82L11.0786 17.6378C9.86927 18.8252 9.86927 20.7567 11.0786 21.9441L12.2394 20.7619ZM12.2394 18.82C12.7957 18.2737 13.7039 18.2737 14.2603 18.82L15.4211 17.6378C14.2202 16.4587 12.2794 16.4587 11.0786 17.6378L12.2394 18.82ZM14.2603 18.82C14.8082 19.358 14.8082 20.2239 14.2603 20.7619L15.4211 21.9441C16.6304 20.7567 16.6304 18.8252 15.4211 17.6378L14.2603 18.82ZM20.6242 15.6956L21.4196 16.4767L22.5804 15.2945L21.785 14.5134L20.6242 15.6956ZM15.4211 18.82L17.8078 16.4767L16.647 15.2944L14.2603 17.6377L15.4211 18.82ZM17.8078 16.4767L18.6032 15.6956L17.4424 14.5134L16.647 15.2945L17.8078 16.4767ZM16.647 16.4767L18.2379 18.0387L19.3987 16.8565L17.8078 15.2945L16.647 16.4767ZM21.785 14.5134C21.4266 14.1616 21.0998 13.8383 20.7993 13.6131C20.4791 13.3732 20.096 13.1716 19.6137 13.1716V14.8284C19.6145 14.8284 19.619 14.8273 19.6395 14.8357C19.6663 14.8466 19.7183 14.8735 19.806 14.9391C19.9969 15.0822 20.2326 15.3112 20.6242 15.6956L21.785 14.5134ZM18.6032 15.6956C18.9948 15.3112 19.2305 15.0822 19.4215 14.9391C19.5091 14.8735 19.5611 14.8466 19.5879 14.8357C19.6084 14.8273 19.6129 14.8284 19.6137 14.8284V13.1716C19.1314 13.1716 18.7483 13.3732 18.4281 13.6131C18.1276 13.8383 17.8008 14.1616 17.4424 14.5134L18.6032 15.6956Z"
              />
            </svg>
            <Input
              id="password"
              type="password"
              placeholder="Password"
              value={formData.password}
              onChange={(e) =>
                setFormData({ ...formData, password: e.target.value })
              }
              required
              disabled={isLoading}
              className="h-10 rounded-lg border border-border bg-muted/50 pl-10 text-foreground placeholder:text-muted-foreground transition-all focus:border-primary focus:bg-muted"
            />
          </div>
        </div>

        {/* Sign In Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="h-12 w-full cursor-pointer rounded-lg border-0 bg-primary px-8 py-3 text-base font-semibold text-primary-foreground shadow-lg transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-primary/90 active:scale-[0.98]"
        >
          {isLoading ? "Signing in..." : "Sign In"}
        </button>

        {/* Email Verification Prompt */}
        {showVerificationPrompt && (
          <div className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
            <p className="text-sm text-amber-200 mb-3">
              Your email is not verified. Please check your inbox or request a new verification email.
            </p>
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={isResending || resendCooldown > 0}
              className="w-full h-10 rounded-lg border border-amber-500/50 bg-amber-500/20 text-amber-200 text-sm font-medium transition-all hover:bg-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isResending
                ? "Sending..."
                : resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : "Resend Verification Email"}
            </button>
          </div>
        )}

        {/* Separator */}
        <div className="flex w-full items-center justify-center gap-8">
          <hr className="h-px w-full border-0 bg-border" />
          <span className="text-muted-foreground">Or</span>
          <hr className="h-px w-full border-0 bg-border" />
        </div>

        {/* Google Sign In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-muted/50 text-foreground hover:bg-muted"
        >
          <Icons.google className="h-5 w-5" />
          <span className="text-sm">Sign In with Google</span>
        </button>

        {/* Sign Up Link */}
        <p className="text-center text-xs text-muted-foreground">
          Don't have an account?{" "}
          <Link
            href={`/signup${callbackUrl !== "/app" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`}
            className="font-medium text-foreground hover:underline"
          >
            Sign up
          </Link>
        </p>

        {/* Terms */}
        <p className="text-center text-xs text-muted-foreground underline">
          Terms of use &amp; Conditions
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
