import { Skeleton } from "@surf/ui/components/skeleton";

export default function CallLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-16 mb-1" />
            <Skeleton className="h-4 w-36" />
          </div>
          <Skeleton className="h-8 w-16 rounded-lg" />
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
          {/* Quick Join Section */}
          <div className="rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <Skeleton className="h-5 w-32 mb-1" />
                <Skeleton className="h-4 w-64 mb-4" />
                <div className="flex gap-2">
                  <Skeleton className="h-11 flex-1 rounded-xl" />
                  <Skeleton className="h-11 w-20 rounded-xl" />
                </div>
              </div>
              <div className="hidden sm:block w-px bg-border" />
              <div className="flex sm:flex-col items-center justify-center gap-3 sm:px-4">
                <Skeleton className="h-10 w-32 rounded-lg" />
              </div>
            </div>
          </div>

          {/* Recent Calls Section */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-9 w-full sm:w-64 rounded-xl" />
            </div>
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="flex items-center gap-4 rounded-xl border border-border bg-muted/20 p-4"
                >
                  <Skeleton className="h-10 w-10 rounded-lg" />
                  <div className="flex-1 min-w-0">
                    <Skeleton className="h-4 w-32 mb-1" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <div className="hidden sm:flex items-center gap-2">
                    <div className="flex -space-x-1.5">
                      {[1, 2, 3].map((j) => (
                        <Skeleton key={j} className="h-6 w-6 rounded-full" />
                      ))}
                    </div>
                    <Skeleton className="h-4 w-4" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
