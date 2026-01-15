import { Skeleton } from "@surf/ui/components/skeleton";

export default function AINotesLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-24 mb-1" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-28 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        <div className="flex h-full">
          {/* Notes List Sidebar */}
          <div className="w-96 border-r border-border flex flex-col">
            {/* Search */}
            <div className="p-4 border-b border-border">
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-auto p-2 space-y-1">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="rounded-xl p-4 bg-muted/20 border border-transparent"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-16 rounded" />
                  </div>
                  <Skeleton className="h-4 w-40 mb-1" />
                  <Skeleton className="h-3 w-full mb-1" />
                  <Skeleton className="h-3 w-3/4" />
                  <div className="mt-3 flex items-center gap-3">
                    <Skeleton className="h-3 w-12" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Note Detail */}
          <div className="flex-1 overflow-auto p-6">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <Skeleton className="h-8 w-64 mb-2" />
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-9 w-20 rounded-lg" />
                  <Skeleton className="h-9 w-20 rounded-lg" />
                  <Skeleton className="h-9 w-20 rounded-lg" />
                </div>
              </div>

              {/* Summary */}
              <div className="rounded-2xl border border-border bg-muted/20 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Skeleton className="h-4 w-4 rounded" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-3/4" />
              </div>

              {/* Key Points */}
              <div className="rounded-2xl border border-border bg-muted/20 p-5">
                <Skeleton className="h-4 w-24 mb-4" />
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-start gap-3">
                      <Skeleton className="h-4 w-4 mt-0.5" />
                      <Skeleton className="h-4 w-full" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Items */}
              <div className="rounded-2xl border border-border bg-muted/20 p-5">
                <Skeleton className="h-4 w-28 mb-4" />
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg bg-muted/30 p-3">
                      <Skeleton className="h-4 w-4 rounded" />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-4 w-48" />
                          <Skeleton className="h-5 w-14 rounded" />
                        </div>
                        <Skeleton className="h-3 w-28 mt-1" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Q&A Section */}
              <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Skeleton className="h-5 w-5 rounded" />
                  <Skeleton className="h-4 w-44" />
                </div>
                <div className="flex gap-2 mb-4">
                  <Skeleton className="h-10 flex-1 rounded-lg" />
                  <Skeleton className="h-10 w-20 rounded-lg" />
                </div>
                <Skeleton className="h-3 w-80" />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
