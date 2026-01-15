"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@surf/ui/components/skeleton";
import { Progress } from "@surf/ui/components/progress";

export default function HomeLoading() {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setValue((current) => {
        if (current >= 90) {
          return current;
        }
        return Math.min(90, current + Math.random() * 15);
      });
    }, 200);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Progress Bar */}
      <div className="fixed top-0 left-0 right-0 z-50">
        <Progress value={value} className="h-1 rounded-none" />
      </div>

      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-40 mb-1" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>
      </header>

      <main className="flex-1 overflow-hidden p-4">
        <div className="mx-auto max-w-7xl h-full flex flex-col gap-4">
          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-lg" />
            ))}
          </div>

          {/* Main Content Grid */}
          <div className="flex-1 grid gap-4 lg:grid-cols-[1fr_1fr_1fr] min-h-0">
            {/* Stats Card */}
            <div className="rounded-2xl border border-border bg-muted/20 p-5">
              <Skeleton className="h-4 w-20 mb-4" />
              <div className="flex items-end gap-4 mb-6">
                <Skeleton className="h-16 w-24" />
                <Skeleton className="h-10 w-16" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>

            {/* Upcoming Card */}
            <div className="rounded-2xl border border-border bg-muted/20 p-5">
              <div className="flex items-center justify-between mb-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-muted/30">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <div className="flex-1">
                      <Skeleton className="h-4 w-32 mb-1" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Activity Card */}
            <div className="rounded-2xl border border-border bg-muted/20 p-5">
              <div className="flex items-center justify-between mb-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-2 rounded-lg">
                    <Skeleton className="h-8 w-8 rounded-full" />
                    <div className="flex-1">
                      <Skeleton className="h-4 w-28 mb-1" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* AI Input */}
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </main>
    </div>
  );
}
