import { Skeleton } from "@surf/ui/components/skeleton";

export default function NotificationsLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div>
          <Skeleton className="h-6 w-32 mb-1" />
          <Skeleton className="h-4 w-28" />
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
          {/* Filters & Search */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {/* Filter Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-border bg-muted/20 p-1">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-8 w-16 sm:w-20 rounded-lg" />
              ))}
            </div>
            {/* Search */}
            <Skeleton className="h-9 w-full sm:w-64 rounded-xl" />
          </div>

          {/* Notifications List */}
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="flex items-start gap-4 rounded-xl border border-border bg-muted/20 p-4"
              >
                {/* Avatar */}
                <div className="relative flex-shrink-0">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <Skeleton className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full" />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <Skeleton className="h-4 w-48 mb-1" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-3 flex items-center gap-2">
                    <Skeleton className="h-8 w-24 rounded-lg" />
                    <Skeleton className="h-8 w-20 rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
