"use client";

import { Icons } from "@surf/ui/components/icons";
import { Card, CardContent } from "@surf/ui/components/card";
import { Badge } from "@surf/ui/components/badge";
import { Bot, Languages, Shield, Zap } from "lucide-react";

const features = [
  {
    icon: Bot,
    title: "AI-Powered Recording",
    description:
      "Automatically record, transcribe, and summarize your meetings with advanced AI technology.",
    badge: "AI",
  },
  {
    icon: Languages,
    title: "Real-Time Translation",
    description:
      "Break language barriers with instant translation supporting 100+ languages during live calls.",
    badge: "AI",
  },
  {
    icon: Icons.videoIcon,
    title: "Crystal Clear Video",
    description:
      "Experience high-quality video calls with adaptive streaming and noise cancellation.",
    badge: "HD",
  },
  {
    icon: Shield,
    title: "End-to-End Encryption",
    description:
      "Your conversations stay private with military-grade encryption and zero data retention.",
    badge: "Secure",
  },
  {
    icon: Icons.users,
    title: "Team Collaboration",
    description:
      "Share screens, collaborate on whiteboards, and manage team meetings effortlessly.",
    badge: "Teams",
  },
  {
    icon: Zap,
    title: "Lightning Fast",
    description:
      "Built with Go and WebRTC for ultra-low latency and 10,000+ concurrent connections.",
    badge: "Fast",
  },
];

const FeaturesSection = () => {
  return (
    <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-12 px-6 py-24">
      <div className="flex flex-col items-center gap-4">
        <Badge className="bg-primary/10 text-primary border-0">
          Features
        </Badge>
        <h2 className="font-lora text-primary/90 max-w-2xl text-center text-3xl font-bold lg:text-4xl">
          Everything you need for modern meetings
        </h2>
        <p className="text-muted-foreground max-w-2xl text-center text-lg">
          Powerful features that make virtual meetings more productive,
          engaging, and accessible for everyone.
        </p>
      </div>

      <div className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature, index) => (
          <Card
            key={index}
            className="border-border hover:border-primary/50 group relative overflow-hidden transition-all duration-300 hover:shadow-lg"
          >
            <CardContent className="flex flex-col gap-4 p-6">
              <div className="flex items-start justify-between">
                <div className="bg-primary/10 text-primary flex h-12 w-12 items-center justify-center rounded-lg">
                  <feature.icon className="h-6 w-6" />
                </div>
                <Badge
                  variant="secondary"
                  className="bg-muted text-muted-foreground text-xs"
                >
                  {feature.badge}
                </Badge>
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-foreground text-lg font-semibold">
                  {feature.title}
                </h3>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  {feature.description}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default FeaturesSection;
