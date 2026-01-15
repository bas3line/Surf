import { Skeleton } from "@surf/ui/components/skeleton";

export default function SettingsLoading() {
  return (
    <div className="flex h-full flex-col overflow-auto bg-background">
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <Skeleton className="h-8 w-24 mb-2" />
          <Skeleton className="h-4 w-56" />
        </div>

        <div className="space-y-8">
          {/* Profile Section */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-16" />
            <div className="rounded-lg border bg-card p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-16 w-16 rounded-lg" />
                <div className="flex-1">
                  <Skeleton className="h-5 w-32 mb-1" />
                  <Skeleton className="h-4 w-48" />
                </div>
              </div>
            </div>
          </div>

          {/* Appearance Section */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-24" />
            <div className="rounded-lg border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <Skeleton className="h-4 w-16 mb-1" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-8 w-20 rounded-lg" />
              </div>
            </div>
          </div>

          {/* Notifications Section */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-28" />
            <div className="rounded-lg border bg-card p-4">
              <div className="divide-y">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center justify-between py-3">
                    <div className="space-y-0.5">
                      <Skeleton className="h-4 w-36 mb-1" />
                      <Skeleton className="h-3 w-48" />
                    </div>
                    <Skeleton className="h-6 w-11 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Call Preferences Section */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-32" />
            <div className="rounded-lg border bg-card p-4">
              <div className="divide-y">
                {[1, 2].map((i) => (
                  <div key={i} className="flex items-center justify-between py-3">
                    <div className="space-y-0.5">
                      <Skeleton className="h-4 w-28 mb-1" />
                      <Skeleton className="h-3 w-44" />
                    </div>
                    <Skeleton className="h-6 w-11 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Calendar Section */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-20" />
            <div className="rounded-lg border bg-card p-4">
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          </div>

          {/* Danger Zone */}
          <div className="space-y-4">
            <Skeleton className="h-4 w-28" />
            <div className="rounded-lg border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <Skeleton className="h-4 w-28 mb-1" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-8 w-16 rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
