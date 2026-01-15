"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@surf/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@surf/ui/components/card";
import { Textarea } from "@/components/ui/textarea";
import FeedbackSlider from "@/components/ui/feedback-slider";
import { Home, Send, X } from "lucide-react";
import { alertToast } from "@surf/ui/lib/alert-toast";

// Helper to get CSRF token from cookie
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/csrf_token=([^;]+)/);
  return match?.[1] ?? null;
}

interface CallFeedbackProps {
  callId: string;
  callName: string;
  onClose?: () => void;
}

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "";

const ratingMap: Record<number, "bad" | "not_bad" | "good"> = {
  1: "bad",
  2: "not_bad",
  3: "good",
};

export function CallFeedback({ callId, callName, onClose }: CallFeedbackProps) {
  const router = useRouter();
  const [rating, setRating] = useState<number>(3);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const csrfToken = getCsrfToken();
      const response = await fetch(`${API_BASE}/api/calls/${callId}/feedback`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(csrfToken && { "x-csrf-token": csrfToken }),
        },
        credentials: "include",
        body: JSON.stringify({
          rating: ratingMap[rating],
          comment: comment.trim() || undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to submit feedback");
      }

      setSubmitted(true);
      alertToast.success("Thank you for your feedback!");

      setTimeout(() => {
        router.push("/app/call");
      }, 1500);
    } catch (error) {
      console.error("Error submitting feedback:", error);
      alertToast.error(error instanceof Error ? error.message : "Failed to submit feedback");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    router.push("/app/call");
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
              <Send className="h-8 w-8 text-green-600 dark:text-green-400" />
            </div>
            <CardTitle className="text-2xl">Thank You!</CardTitle>
            <CardDescription className="text-base">
              Your feedback helps us improve the experience.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg overflow-hidden">
        <CardHeader className="text-center space-y-2 pb-2">
          <CardTitle className="text-xl">Call Ended</CardTitle>
          <CardDescription className="text-sm">
            {callName}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6 p-0">
          <div className="h-[450px]">
            <FeedbackSlider
              title="How was your call experience?"
              onRatingChange={setRating}
              className="rounded-none"
            />
          </div>

          <div className="px-6 space-y-4">
            <div className="space-y-2">
              <label htmlFor="comment" className="text-sm font-medium text-muted-foreground">
                Any additional feedback? (optional)
              </label>
              <Textarea
                id="comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us more about your experience..."
                className="resize-none"
                rows={3}
              />
            </div>

            <div className="flex gap-3 pb-6">
              <Button
                variant="outline"
                onClick={handleSkip}
                className="flex-1 gap-2"
              >
                <X className="h-4 w-4" />
                Skip
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 gap-2"
              >
                {isSubmitting ? (
                  "Submitting..."
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit Feedback
                  </>
                )}
              </Button>
            </div>

            <div className="text-center pb-4">
              <button
                onClick={() => router.push("/app/call")}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1"
              >
                <Home className="h-3 w-3" />
                Return to Calls
              </button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
