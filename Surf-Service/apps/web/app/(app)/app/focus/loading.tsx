import { Skeleton } from "@surf/ui/components/skeleton";

export default function FocusLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-6 w-28 mb-1" />
            <Skeleton className="h-4 w-44" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl">
          <div className="space-y-6">
            {/* Timer Display */}
            <div className="relative overflow-hidden rounded-3xl border border-border bg-muted/20 p-8">
              <div className="flex flex-col items-center justify-center">
                {/* Circular Timer */}
                <div className="relative mb-6">
                  <Skeleton className="h-64 w-64 rounded-full" />
                </div>

                {/* Goal Input */}
                <Skeleton className="h-12 w-full max-w-md mb-6 rounded-xl" />

                {/* Controls */}
                <div className="flex items-center gap-3">
                  <Skeleton className="h-14 w-40 rounded-2xl" />
                </div>
              </div>
            </div>

            {/* Settings Panel */}
            <div className="rounded-2xl border border-border bg-muted/20 p-5">
              <Skeleton className="h-4 w-32 mb-4" />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Skeleton className="h-3 w-40 mb-2" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
                <div>
                  <Skeleton className="h-3 w-36 mb-2" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
