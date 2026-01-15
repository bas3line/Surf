import { Skeleton } from "@surf/ui/components/skeleton";

export default function ProfileLoading() {
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <div className="px-10">
        <div className="mx-auto max-w-md py-16">
          {/* Header */}
          <div className="mb-8 flex items-center justify-center gap-4">
            <Skeleton className="h-px w-8" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-px w-8" />
          </div>

          <div className="flex flex-col items-center gap-6 text-center">
            {/* Profile Image */}
            <div className="rounded-2xl border border-border bg-muted/20 p-2">
              <Skeleton className="h-28 w-28 rounded-xl" />
            </div>

            {/* Name & Email */}
            <div className="space-y-2 flex flex-col items-center">
              <div className="flex items-center justify-center gap-2">
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-8 w-8 rounded-xl" />
              </div>
              <Skeleton className="h-5 w-52" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
