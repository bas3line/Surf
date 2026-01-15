"use client";

import { Icons } from "@surf/ui/components/icons";
import { Card, CardContent } from "@surf/ui/components/card";
import { Globe, Shield, Zap } from "lucide-react";

const stats = [
  {
    icon: Icons.timer,
    value: "10,000+",
    label: "Concurrent Connections",
    description: "Powered by Go goroutines",
  },
  {
    icon: Globe,
    value: "100+",
    label: "Languages Supported",
    description: "Real-time translation with AI",
  },
  {
    icon: Shield,
    value: "256-bit",
    label: "End-to-End Encryption",
    description: "Military-grade security",
  },
  {
    icon: Zap,
    value: "<50ms",
    label: "Ultra-Low Latency",
    description: "WebRTC mesh topology",
  },
];

const StatsSection = () => {
  return (
    <div className="bg-muted/50 relative w-full py-24">
      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-12 px-6">
        <div className="flex flex-col items-center gap-4">
          <h2 className="font-lora text-primary/90 max-w-2xl text-center text-3xl font-bold lg:text-4xl">
            Built for performance and scale
          </h2>
          <p className="text-muted-foreground max-w-2xl text-center text-lg">
            Experience the power of modern infrastructure designed for seamless,
            high-quality video communication.
          </p>
        </div>

        <div className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => (
            <Card
              key={index}
              className="border-border bg-background group relative overflow-hidden transition-all duration-300 hover:shadow-md"
            >
              <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
                <div className="bg-primary/10 text-primary flex h-14 w-14 items-center justify-center rounded-full">
                  <stat.icon className="h-7 w-7" />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="text-primary text-3xl font-bold">
                    {stat.value}
                  </div>
                  <div className="text-foreground text-sm font-semibold">
                    {stat.label}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {stat.description}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default StatsSection;
