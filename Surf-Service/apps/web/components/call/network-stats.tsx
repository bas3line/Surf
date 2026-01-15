"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@surf/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@surf/ui/components/popover";
import { cn } from "@surf/ui/lib/utils";
import { FiWifi, FiActivity, FiArrowUp, FiArrowDown, FiClock, FiAlertTriangle } from "react-icons/fi";
import { type NetworkQuality, type NetworkStats, calculateNetworkQuality } from "@/lib/media-settings";

interface NetworkStatsDisplayProps {
  peerConnection: RTCPeerConnection | null;
  className?: string;
  showDetails?: boolean;
  pollingInterval?: number;
}

interface DetailedStats {
  // Inbound
  inboundBitrate: number;
  packetsReceived: number;
  packetsLost: number;
  jitter: number;
  // Outbound
  outboundBitrate: number;
  packetsSent: number;
  // Connection
  roundTripTime: number;
  connectionState: RTCPeerConnectionState;
  iceConnectionState: RTCIceConnectionState;
  // Calculated
  quality: NetworkQuality;
  packetLossPercent: number;
}

const DEFAULT_STATS: DetailedStats = {
  inboundBitrate: 0,
  packetsReceived: 0,
  packetsLost: 0,
  jitter: 0,
  outboundBitrate: 0,
  packetsSent: 0,
  roundTripTime: 0,
  connectionState: "new",
  iceConnectionState: "new",
  quality: "unknown",
  packetLossPercent: 0,
};

const qualityConfig: Record<NetworkQuality, { label: string; color: string; icon: React.ReactNode }> = {
  excellent: {
    label: "Excellent",
    color: "text-green-500",
    icon: <FiWifi className="h-4 w-4" />,
  },
  good: {
    label: "Good",
    color: "text-emerald-500",
    icon: <FiWifi className="h-4 w-4" />,
  },
  fair: {
    label: "Fair",
    color: "text-yellow-500",
    icon: <FiWifi className="h-4 w-4" />,
  },
  poor: {
    label: "Poor",
    color: "text-red-500",
    icon: <FiAlertTriangle className="h-4 w-4" />,
  },
  unknown: {
    label: "Unknown",
    color: "text-muted-foreground",
    icon: <FiWifi className="h-4 w-4" />,
  },
};

export function NetworkStatsDisplay({
  peerConnection,
  className,
  showDetails = true,
  pollingInterval = 2000,
}: NetworkStatsDisplayProps) {
  const [stats, setStats] = useState<DetailedStats>(DEFAULT_STATS);
  const [prevStats, setPrevStats] = useState<{
    bytesReceived: number;
    bytesSent: number;
    timestamp: number;
  } | null>(null);

  const collectStats = useCallback(async () => {
    if (!peerConnection) {
      setStats(DEFAULT_STATS);
      return;
    }

    try {
      const report = await peerConnection.getStats();
      let inboundBytesReceived = 0;
      let outboundBytesSent = 0;
      let packetsReceived = 0;
      let packetsLost = 0;
      let packetsSent = 0;
      let jitter = 0;
      let roundTripTime = 0;
      let jitterCount = 0;
      let rttCount = 0;

      report.forEach((stat) => {
        if (stat.type === "inbound-rtp" && stat.kind === "video") {
          inboundBytesReceived += stat.bytesReceived || 0;
          packetsReceived += stat.packetsReceived || 0;
          packetsLost += stat.packetsLost || 0;
          if (stat.jitter) {
            jitter += stat.jitter;
            jitterCount++;
          }
        }

        if (stat.type === "outbound-rtp" && stat.kind === "video") {
          outboundBytesSent += stat.bytesSent || 0;
          packetsSent += stat.packetsSent || 0;
        }

        if (stat.type === "candidate-pair" && stat.state === "succeeded") {
          if (stat.currentRoundTripTime) {
            roundTripTime += stat.currentRoundTripTime * 1000; // Convert to ms
            rttCount++;
          }
        }
      });

      const now = Date.now();
      let inboundBitrate = 0;
      let outboundBitrate = 0;

      if (prevStats) {
        const timeDiff = (now - prevStats.timestamp) / 1000; // seconds
        if (timeDiff > 0) {
          inboundBitrate = ((inboundBytesReceived - prevStats.bytesReceived) * 8) / timeDiff;
          outboundBitrate = ((outboundBytesSent - prevStats.bytesSent) * 8) / timeDiff;
        }
      }

      setPrevStats({
        bytesReceived: inboundBytesReceived,
        bytesSent: outboundBytesSent,
        timestamp: now,
      });

      const avgJitter = jitterCount > 0 ? (jitter / jitterCount) * 1000 : 0; // Convert to ms
      const avgRtt = rttCount > 0 ? roundTripTime / rttCount : 0;
      const totalPackets = packetsReceived + packetsLost;
      const packetLossPercent = totalPackets > 0 ? (packetsLost / totalPackets) * 100 : 0;

      const quality = calculateNetworkQuality({
        packetLoss: packetLossPercent,
        latency: avgRtt,
        jitter: avgJitter,
      });

      setStats({
        inboundBitrate,
        packetsReceived,
        packetsLost,
        jitter: avgJitter,
        outboundBitrate,
        packetsSent,
        roundTripTime: avgRtt,
        connectionState: peerConnection.connectionState,
        iceConnectionState: peerConnection.iceConnectionState,
        quality,
        packetLossPercent,
      });
    } catch (err) {
      console.error("Failed to collect stats:", err);
    }
  }, [peerConnection, prevStats]);

  useEffect(() => {
    collectStats();
    const interval = setInterval(collectStats, pollingInterval);
    return () => clearInterval(interval);
  }, [collectStats, pollingInterval]);

  const formatBitrate = (bps: number): string => {
    if (bps >= 1_000_000) {
      return `${(bps / 1_000_000).toFixed(1)} Mbps`;
    }
    if (bps >= 1_000) {
      return `${(bps / 1_000).toFixed(0)} Kbps`;
    }
    return `${bps.toFixed(0)} bps`;
  };

  const qualityInfo = qualityConfig[stats.quality];

  if (!showDetails) {
    return (
      <div className={cn("flex items-center gap-1.5", qualityInfo.color, className)}>
        {qualityInfo.icon}
        <span className="text-xs font-medium">{qualityInfo.label}</span>
      </div>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn("gap-1.5 h-8", className)}
        >
          <span className={qualityInfo.color}>{qualityInfo.icon}</span>
          <span className="text-xs">{qualityInfo.label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4" align="end">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h4 className="font-medium">Connection Quality</h4>
            <div className={cn("flex items-center gap-1.5", qualityInfo.color)}>
              {qualityInfo.icon}
              <span className="text-sm font-medium">{qualityInfo.label}</span>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-3">
            {/* Download */}
            <div className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <FiArrowDown className="h-3.5 w-3.5" />
                <span className="text-xs">Download</span>
              </div>
              <p className="text-sm font-medium">{formatBitrate(stats.inboundBitrate)}</p>
            </div>

            {/* Upload */}
            <div className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <FiArrowUp className="h-3.5 w-3.5" />
                <span className="text-xs">Upload</span>
              </div>
              <p className="text-sm font-medium">{formatBitrate(stats.outboundBitrate)}</p>
            </div>

            {/* Latency */}
            <div className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <FiClock className="h-3.5 w-3.5" />
                <span className="text-xs">Latency</span>
              </div>
              <p className="text-sm font-medium">{stats.roundTripTime.toFixed(0)} ms</p>
            </div>

            {/* Jitter */}
            <div className="rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <FiActivity className="h-3.5 w-3.5" />
                <span className="text-xs">Jitter</span>
              </div>
              <p className="text-sm font-medium">{stats.jitter.toFixed(1)} ms</p>
            </div>
          </div>

          {/* Packet Loss */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Packet Loss</span>
              <span
                className={cn(
                  "font-medium",
                  stats.packetLossPercent > 5
                    ? "text-red-500"
                    : stats.packetLossPercent > 2
                    ? "text-yellow-500"
                    : "text-green-500"
                )}
              >
                {stats.packetLossPercent.toFixed(2)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  stats.packetLossPercent > 5
                    ? "bg-red-500"
                    : stats.packetLossPercent > 2
                    ? "bg-yellow-500"
                    : "bg-green-500"
                )}
                style={{ width: `${Math.min(100, stats.packetLossPercent * 10)}%` }}
              />
            </div>
          </div>

          {/* Connection State */}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Connection: {stats.connectionState}</span>
            <span>ICE: {stats.iceConnectionState}</span>
          </div>

          {/* Troubleshooting Tips */}
          {stats.quality === "poor" && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
              <p className="text-xs text-amber-600 dark:text-amber-400">
                <strong>Tips:</strong> Try closing other apps, moving closer to your router, or switching to a wired connection.
              </p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
