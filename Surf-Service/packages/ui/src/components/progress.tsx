"use client"

import * as React from "react"
import { Progress as BaseProgress } from "@base-ui-components/react/progress"
import { cn } from "@surf/ui/lib/utils"

function Progress({
  className,
  value,
  children,
  ...props
}: React.ComponentProps<typeof BaseProgress.Root>) {
  return (
    <BaseProgress.Root
      data-slot="progress"
      value={value}
      className={cn("flex w-full flex-col gap-2", className)}
      {...props}
    >
      {children ?? (
        <>
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </>
      )}
    </BaseProgress.Root>
  )
}

function ProgressTrack({
  className,
  children,
  ...props
}: React.ComponentProps<typeof BaseProgress.Track>) {
  return (
    <BaseProgress.Track
      data-slot="progress-track"
      className={cn(
        "bg-secondary relative h-2 w-full overflow-hidden rounded-full",
        className
      )}
      {...props}
    >
      {children}
    </BaseProgress.Track>
  )
}

function ProgressIndicator({
  className,
  ...props
}: React.ComponentProps<typeof BaseProgress.Indicator>) {
  return (
    <BaseProgress.Indicator
      data-slot="progress-indicator"
      className={cn(
        "bg-primary h-full w-full flex-1 rounded-full transition-transform duration-300 ease-out",
        className
      )}
      {...props}
    />
  )
}

function ProgressLabel({
  className,
  ...props
}: React.ComponentProps<typeof BaseProgress.Label>) {
  return (
    <BaseProgress.Label
      data-slot="progress-label"
      className={cn("text-sm font-medium", className)}
      {...props}
    />
  )
}

function ProgressValue({
  className,
  ...props
}: React.ComponentProps<typeof BaseProgress.Value>) {
  return (
    <BaseProgress.Value
      data-slot="progress-value"
      className={cn("text-muted-foreground text-sm tabular-nums", className)}
      {...props}
    />
  )
}

export {
  Progress,
  ProgressTrack,
  ProgressIndicator,
  ProgressLabel,
  ProgressValue,
}
