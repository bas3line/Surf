"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@surf/ui/components/button";
import { authClient } from "@surf/auth/auth-client";

export default function VerifyEmailCallbackPage() {
  const [countdown, setCountdown] = useState(3);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    // Check if user is already logged in (session was set by verification)
    const checkSession = async () => {
      try {
        const { data } = await authClient.getSession();
        if (data?.session) {
          setIsLoggedIn(true);
        }
      } catch {
        // No session, user needs to log in
      }
    };

    checkSession();

    // Start countdown for redirect
    let count = 3;
    const interval = setInterval(() => {
      count--;
      setCountdown(count);
      if (count <= 0) {
        clearInterval(interval);
        // Redirect to app if logged in, otherwise to login
        window.location.href = isLoggedIn ? "/app" : "/login";
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isLoggedIn]);

  const handleContinue = () => {
    window.location.href = isLoggedIn ? "/app" : "/login";
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
          <div className="text-center">
            <div className="flex justify-center mb-6">
              <div className="h-16 w-16 rounded-full bg-green-500/10 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-green-500" />
              </div>
            </div>
            <h1 className="text-xl font-semibold text-foreground mb-2">
              Email Verified! 🎉
            </h1>
            <p className="text-sm text-muted-foreground mb-6">
              Your email has been successfully verified.
              {isLoggedIn 
                ? " You're all set!" 
                : " Please log in to continue."}
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              Redirecting in {countdown}...
            </p>
            <Button onClick={handleContinue} className="w-full">
              {isLoggedIn ? "Go to Dashboard" : "Log In Now"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

