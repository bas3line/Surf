"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import {
  CALENDAR_QUERY,
  type CalendarConnection,
  type CalendarProvider,
} from "@/lib/QUERIES";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@surf/ui/components/card";
import { Button } from "@surf/ui/components/button";
import { Badge } from "@surf/ui/components/badge";
import { Skeleton } from "@surf/ui/components/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@surf/ui/components/alert-dialog";
import { alertToast } from "@surf/ui/lib/alert-toast";
import {
  Calendar,
  RefreshCw,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";

// SVG icons for Google and Microsoft
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function MicrosoftIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.4 24H0V12.6h11.4V24z" fill="#00A4EF"/>
      <path d="M24 24H12.6V12.6H24V24z" fill="#FFB900"/>
      <path d="M11.4 11.4H0V0h11.4v11.4z" fill="#F25022"/>
      <path d="M24 11.4H12.6V0H24v11.4z" fill="#7FBA00"/>
    </svg>
  );
}

function ConnectionCard({
  connection,
  onSync,
  onDelete,
  isSyncing,
  isDeleting,
}: {
  connection: CalendarConnection;
  onSync: () => void;
  onDelete: () => void;
  isSyncing: boolean;
  isDeleting: boolean;
}) {
  const providerName = connection.provider === "google" ? "Google Calendar" : "Outlook Calendar";
  const Icon = connection.provider === "google" ? GoogleIcon : MicrosoftIcon;

  const statusBadge = () => {
    switch (connection.syncStatus) {
      case "active":
        return (
          <Badge variant="default" className="bg-green-600">
            <Check className="h-3 w-3 mr-1" /> Connected
          </Badge>
        );
      case "paused":
        return (
          <Badge variant="secondary">
            Paused
          </Badge>
        );
      case "error":
        return (
          <Badge variant="destructive">
            <AlertCircle className="h-3 w-3 mr-1" /> Error
          </Badge>
        );
      case "disconnected":
        return (
          <Badge variant="outline">
            Disconnected
          </Badge>
        );
      default:
        return null;
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-muted rounded-lg">
              <Icon className="h-8 w-8" />
            </div>
            <div>
              <h3 className="font-semibold">{providerName}</h3>
              <p className="text-sm text-muted-foreground">{connection.email}</p>
              {connection.lastSyncAt && (
                <p className="text-xs text-muted-foreground mt-1">
                  Last synced: {new Date(connection.lastSyncAt).toLocaleString()}
                </p>
              )}
              {connection.syncError && (
                <p className="text-xs text-red-500 mt-1">{connection.syncError}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {statusBadge()}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 mt-4 pt-4 border-t">
          <Button
            variant="outline"
            size="sm"
            onClick={onSync}
            disabled={isSyncing || isDeleting}
          >
            {isSyncing ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Sync Now
          </Button>
          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isSyncing || isDeleting}
                >
                  {isDeleting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-2" />
                  )}
                  Disconnect
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Disconnect {providerName}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will remove the calendar connection and all synced events.
                  You can reconnect at any time.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete}>
                  Disconnect
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}

function ConnectProviderCard({
  provider,
  onConnect,
  isConnecting,
  isConnected,
}: {
  provider: CalendarProvider;
  onConnect: () => void;
  isConnecting: boolean;
  isConnected: boolean;
}) {
  const providerName = provider === "google" ? "Google Calendar" : "Outlook Calendar";
  const description =
    provider === "google"
      ? "Sync your Google Calendar events and export meetings"
      : "Sync your Outlook Calendar events and export meetings";
  const Icon = provider === "google" ? GoogleIcon : MicrosoftIcon;

  return (
    <Card className={isConnected ? "opacity-50" : ""}>
      <CardContent className="pt-6">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-muted rounded-lg">
            <Icon className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold">{providerName}</h3>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <Button
            onClick={onConnect}
            disabled={isConnecting || isConnected}
            variant={isConnected ? "secondary" : "default"}
          >
            {isConnecting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : isConnected ? (
              <Check className="h-4 w-4 mr-2" />
            ) : (
              <ExternalLink className="h-4 w-4 mr-2" />
            )}
            {isConnected ? "Connected" : "Connect"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function CalendarSettings() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [connectingProvider, setConnectingProvider] = useState<CalendarProvider | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Handle OAuth callback messages
  useEffect(() => {
    const calendarConnected = searchParams.get("calendar_connected");
    const calendarError = searchParams.get("calendar_error");

    if (calendarConnected) {
      alertToast.success(`${calendarConnected === "google" ? "Google" : "Outlook"} Calendar connected successfully!`);
      queryClient.invalidateQueries({ queryKey: ["calendar-connections"] });
      // Clean up URL
      window.history.replaceState({}, "", window.location.pathname);
    }

    if (calendarError) {
      alertToast.error(`Failed to connect calendar: ${calendarError}`);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [searchParams, queryClient]);

  const { data: connections, isLoading } = useQuery<CalendarConnection[]>({
    queryKey: ["calendar-connections"],
    queryFn: CALENDAR_QUERY.getConnections,
  });

  const connectMutation = useMutation({
    mutationFn: async (provider: CalendarProvider) => {
      const authUrl = await CALENDAR_QUERY.getAuthUrl(provider);
      window.location.href = authUrl;
    },
    onMutate: (provider) => {
      setConnectingProvider(provider);
    },
    onError: (error) => {
      alertToast.error("Failed to initiate calendar connection");
      setConnectingProvider(null);
    },
  });

  const syncMutation = useMutation({
    mutationFn: CALENDAR_QUERY.syncCalendar,
    onMutate: (connectionId) => {
      setSyncingId(connectionId);
    },
    onSuccess: (syncedCount) => {
      alertToast.success(`Synced ${syncedCount} events`);
      queryClient.invalidateQueries({ queryKey: ["calendar-connections"] });
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
    },
    onError: () => {
      alertToast.error("Failed to sync calendar");
    },
    onSettled: () => {
      setSyncingId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: CALENDAR_QUERY.deleteConnection,
    onMutate: (connectionId) => {
      setDeletingId(connectionId);
    },
    onSuccess: () => {
      alertToast.success("Calendar disconnected");
      queryClient.invalidateQueries({ queryKey: ["calendar-connections"] });
    },
    onError: () => {
      alertToast.error("Failed to disconnect calendar");
    },
    onSettled: () => {
      setDeletingId(null);
    },
  });

  const connectedProviders = new Set(connections?.map((c) => c.provider) || []);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Calendar Integration
        </h3>
        <p className="text-sm text-muted-foreground">
          Connect your calendars to sync events and export meetings
        </p>
      </div>

      {/* Connected Calendars */}
      {connections && connections.length > 0 && (
        <div className="space-y-4">
          <h4 className="text-sm font-medium text-muted-foreground">Connected Calendars</h4>
          {connections.map((connection) => (
            <ConnectionCard
              key={connection.id}
              connection={connection}
              onSync={() => syncMutation.mutate(connection.id)}
              onDelete={() => deleteMutation.mutate(connection.id)}
              isSyncing={syncingId === connection.id}
              isDeleting={deletingId === connection.id}
            />
          ))}
        </div>
      )}

      {/* Available Providers */}
      <div className="space-y-4">
        <h4 className="text-sm font-medium text-muted-foreground">
          {connections && connections.length > 0 ? "Add Another Calendar" : "Connect a Calendar"}
        </h4>
        <div className="grid gap-4">
          <ConnectProviderCard
            provider="google"
            onConnect={() => connectMutation.mutate("google")}
            isConnecting={connectingProvider === "google"}
            isConnected={connectedProviders.has("google")}
          />
          <ConnectProviderCard
            provider="outlook"
            onConnect={() => connectMutation.mutate("outlook")}
            isConnecting={connectingProvider === "outlook"}
            isConnected={connectedProviders.has("outlook")}
          />
        </div>
      </div>

      {/* Info */}
      <Card className="bg-muted/50">
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <AlertCircle className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                <strong>What gets synced:</strong> Your calendar events will be imported
                so you can see them alongside your scheduled meetings.
              </p>
              <p>
                <strong>Export meetings:</strong> You can export your scheduled meetings
                to your connected calendars to send invites to attendees.
              </p>
              <p>
                <strong>Privacy:</strong> We only read your calendar events. We never
                modify or delete your existing calendar entries.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default CalendarSettings;
