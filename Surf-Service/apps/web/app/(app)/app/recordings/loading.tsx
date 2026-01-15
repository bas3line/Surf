import { Skeleton } from "@surf/ui/components/skeleton";

export default function RecordingsLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div>
          <Skeleton className="h-6 w-28 mb-1" />
          <Skeleton className="h-4 w-48" />
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
          {/* Search Bar */}
          <Skeleton className="h-12 w-full rounded-xl" />

          {/* Recordings List */}
          <div className="space-y-3 sm:space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="rounded-xl sm:rounded-2xl border border-border bg-muted/20 p-3 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                  {/* Video Preview */}
                  <Skeleton className="w-full sm:w-48 h-32 sm:h-28 rounded-lg" />

                  {/* Content */}
                  <div className="flex-1 min-w-0 w-full">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                      <div className="flex-1 min-w-0">
                        <Skeleton className="h-5 w-48 mb-2" />
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <Skeleton className="h-3 w-24" />
                          <Skeleton className="h-3 w-16" />
                          <Skeleton className="h-3 w-12" />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-2 sm:mt-0">
                        <Skeleton className="h-8 w-8 rounded-lg" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                      </div>
                    </div>

                    {/* Transcription Preview */}
                    <div className="mt-2 sm:mt-3 rounded-lg border border-border/50 bg-muted/20 p-2 sm:p-3">
                      <Skeleton className="h-3 w-20 mb-2" />
                      <Skeleton className="h-4 w-full mb-1" />
                      <Skeleton className="h-4 w-3/4" />
                    </div>

                    {/* Status Tags */}
                    <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-2">
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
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
