"use client";

import AnalyticsSection from "@/components/app/section/analytics-section";

export default function AnalyticsPage() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Analytics</h1>
          <p className="text-xs text-muted-foreground">Track your meeting insights</p>
        </div>
      </header>
      <div className="flex-1">
        <AnalyticsSection />
      </div>
    </div>
  );
}
