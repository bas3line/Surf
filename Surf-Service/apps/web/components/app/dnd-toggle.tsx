"use client";

import { useState } from "react";
import { useDND } from "@/contexts/dnd-context";
import { Button } from "@surf/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@surf/ui/components/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@surf/ui/components/dialog";
import { Label } from "@surf/ui/components/label";
import { Switch } from "@surf/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@surf/ui/components/tooltip";
import { Moon, Clock, Bell, BellOff, Settings } from "lucide-react";
import { cn } from "@surf/ui/lib/utils";

interface DNDToggleProps {
  className?: string;
  showLabel?: boolean;
}

export function DNDToggle({ className, showLabel = true }: DNDToggleProps) {
  const { isEnabled, settings, enable, disable, updateSettings, timeRemaining } = useDND();
  const [showSettings, setShowSettings] = useState(false);

  const formatTimeRemaining = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    if (hours > 0) {
      return `${hours}h ${remainingMinutes}m`;
    }
    return `${minutes}m`;
  };

  const quickDurations = [
    { label: "30 minutes", minutes: 30 },
    { label: "1 hour", minutes: 60 },
    { label: "2 hours", minutes: 120 },
    { label: "4 hours", minutes: 240 },
    { label: "Until tomorrow", minutes: getMinutesUntilTomorrow() },
  ];

  return (
    <>
      <DropdownMenu>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 transition-colors",
                    isEnabled
                      ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    className
                  )}
                >
                  {isEnabled ? (
                    <BellOff className="h-4 w-4 shrink-0" />
                  ) : (
                    <Bell className="h-4 w-4 shrink-0" />
                  )}
                  {showLabel && (
                    <span className="text-sm group-data-[state=collapsed]:hidden">
                      {isEnabled ? "DND On" : "DND"}
                    </span>
                  )}
                  {isEnabled && timeRemaining && (
                    <span className="text-xs opacity-70 group-data-[state=collapsed]:hidden">
                      {formatTimeRemaining(timeRemaining)}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>
              <p>Do Not Disturb {isEnabled ? "(Active)" : ""}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <DropdownMenuContent
          align="end"
          className="w-56 border-border bg-popover"
        >
          <div className="px-2 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Do Not Disturb</span>
              <Switch
                checked={isEnabled}
                onCheckedChange={(checked) => {
                  if (checked) {
                    enable();
                  } else {
                    disable();
                  }
                }}
              />
            </div>
            {isEnabled && timeRemaining && (
              <p className="text-xs text-muted-foreground mt-1">
                Ends in {formatTimeRemaining(timeRemaining)}
              </p>
            )}
          </div>

          <DropdownMenuSeparator className="bg-border" />

          <div className="px-2 py-1.5">
            <p className="text-xs text-muted-foreground mb-2">Enable for:</p>
            {quickDurations.map((duration) => (
              <DropdownMenuItem
                key={duration.minutes}
                onClick={() => enable(duration.minutes)}
                className="text-sm hover:bg-muted"
              >
                <Clock className="mr-2 h-4 w-4" />
                {duration.label}
              </DropdownMenuItem>
            ))}
          </div>

          <DropdownMenuSeparator className="bg-border" />

          <DropdownMenuItem
            onClick={() => setShowSettings(true)}
            className="text-sm hover:bg-muted"
          >
            <Settings className="mr-2 h-4 w-4" />
            DND Settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* DND Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Moon className="h-5 w-5" />
              Do Not Disturb Settings
            </DialogTitle>
            <DialogDescription>
              Configure how Do Not Disturb mode behaves.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="mute-notifications">Mute Notifications</Label>
                <p className="text-xs text-muted-foreground">
                  Silence all notification sounds
                </p>
              </div>
              <Switch
                id="mute-notifications"
                checked={settings.muteNotifications}
                onCheckedChange={(checked) =>
                  updateSettings({ muteNotifications: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="mute-channels">Mute Channel Messages</Label>
                <p className="text-xs text-muted-foreground">
                  Don't show notifications for channel messages
                </p>
              </div>
              <Switch
                id="mute-channels"
                checked={settings.muteChannels}
                onCheckedChange={(checked) =>
                  updateSettings({ muteChannels: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="show-status">Show Status Indicator</Label>
                <p className="text-xs text-muted-foreground">
                  Display a DND badge on your profile
                </p>
              </div>
              <Switch
                id="show-status"
                checked={settings.showStatusIndicator}
                onCheckedChange={(checked) =>
                  updateSettings({ showStatusIndicator: checked })
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSettings(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Compact DND indicator for the nav user section
export function DNDIndicator({ className }: { className?: string }) {
  const { isEnabled } = useDND();

  if (!isEnabled) return null;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full bg-purple-500/20",
              className
            )}
          >
            <Moon className="h-3 w-3 text-purple-600 dark:text-purple-400" />
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p>Do Not Disturb is active</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function getMinutesUntilTomorrow(): number {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0); // 9 AM tomorrow
  return Math.ceil((tomorrow.getTime() - now.getTime()) / 60000);
}
