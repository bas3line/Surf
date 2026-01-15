"use client";

import { useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { XCircle, Loader2 } from "lucide-react";
import { Button } from "@surf/ui/components/button";
import { useState } from "react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const hasRedirected = useRef(false);

  useEffect(() => {
    if (hasRedirected.current) return;
    
    const token = searchParams.get("token");

    if (!token) {
      setError("No verification token provided");
      return;
    }

    // Redirect to the API endpoint directly
    // This allows the browser to properly handle the redirect and set cookies
    // The API will redirect to /verify-email/callback on success
    hasRedirected.current = true;
    
    const verifyUrl = `/api/auth/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent("/verify-email/callback")}`;
    window.location.href = verifyUrl;
  }, [searchParams]);

  const handleGoToLogin = () => {
    window.location.href = "/login";
  };

  // Show error state if there's no token
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-md">
          <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
            <div className="text-center">
              <div className="flex justify-center mb-6">
                <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
                  <XCircle className="h-8 w-8 text-destructive" />
                </div>
              </div>
              <h1 className="text-xl font-semibold text-foreground mb-2">
                Verification Failed
              </h1>
              <p className="text-sm text-muted-foreground mb-6">
                {error}
              </p>
              <div className="space-y-3">
                <Button onClick={handleGoToLogin} className="w-full">
                  Go to Login
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show loading while redirecting to API
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
          <div className="text-center">
            <div className="flex justify-center mb-6">
              <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
              </div>
            </div>
            <h1 className="text-xl font-semibold text-foreground mb-2">
              Verifying your email...
            </h1>
            <p className="text-sm text-muted-foreground">
              Please wait while we verify your email address.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-md">
          <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
            <div className="text-center">
              <div className="flex justify-center mb-6">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                </div>
              </div>
              <h1 className="text-xl font-semibold text-foreground mb-2">
                Loading...
              </h1>
            </div>
          </div>
        </div>
      </div>
    }>
      <VerifyEmailContent />
    </Suspense>
  );
}

