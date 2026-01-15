"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@surf/ui/components/card";
import { Button } from "@surf/ui/components/button";
import { useRouter } from "next/navigation";
import { PhoneOff, Clock, Home } from "lucide-react";

interface MeetingEndedProps {
  callName: string;
  endedAt: Date;
}

export function MeetingEnded({ callName, endedAt }: MeetingEndedProps) {
  const router = useRouter();

  const formatEndTime = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - new Date(date).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    if (diffHours > 0) {
      return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
    }
    if (diffMins > 0) {
      return `${diffMins} minute${diffMins > 1 ? "s" : ""} ago`;
    }
    return "just now";
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
            <PhoneOff className="h-8 w-8 text-destructive" />
          </div>
          <CardTitle className="text-2xl">Meeting Has Ended</CardTitle>
          <CardDescription className="text-base">
            The host has ended the meeting
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3 p-4 rounded-lg border bg-muted/50">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Meeting name:</span>
              <span className="font-medium">{callName}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Ended:
              </span>
              <span className="font-medium">{formatEndTime(endedAt)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <Button
              onClick={() => router.push("/app/call")}
              className="w-full gap-2"
            >
              <Home className="h-4 w-4" />
              Return to Calls
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Thank you for joining this meeting
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
