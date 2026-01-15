import { Skeleton } from "@surf/ui/components/skeleton";

export default function ScheduleLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-24 mb-1" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      </header>

      {/* Calendar View Skeleton */}
      <main className="flex-1 overflow-hidden p-4 sm:p-6">
        <div className="h-full flex flex-col gap-4">
          {/* Calendar Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-20 rounded-lg" />
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="flex-1 rounded-xl border border-border bg-muted/20 p-4">
            {/* Day Headers */}
            <div className="grid grid-cols-7 gap-2 mb-4">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <Skeleton key={day} className="h-6 w-full rounded" />
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-2">
              {[...Array(35)].map((_, i) => (
                <div key={i} className="aspect-square p-2">
                  <Skeleton className="h-full w-full rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
