"use client";

import React from "react";
import Link from "next/link";
import { GlassEffect, GlassButton, GlassFilter } from "@surf/ui/components/liquid-glass";
import { Bot, Languages, Video, Shield, Search, Mic } from "lucide-react";

interface FeatureIcon {
  icon: React.ReactNode;
  label: string;
  description: string;
}

const features: FeatureIcon[] = [
  {
    icon: <Video className="w-8 h-8 text-white" />,
    label: "4K Video",
    description: "Crystal clear video with adaptive bitrate",
  },
  {
    icon: <Mic className="w-8 h-8 text-white" />,
    label: "Transcription",
    description: "Real-time transcription with 99.5% accuracy",
  },
  {
    icon: <Languages className="w-8 h-8 text-white" />,
    label: "Translation",
    description: "Live translation in 100+ languages",
  },
  {
    icon: <Bot className="w-8 h-8 text-white" />,
    label: "AI Summary",
    description: "Automatic meeting summaries & action items",
  },
  {
    icon: <Search className="w-8 h-8 text-white" />,
    label: "Semantic Search",
    description: "Find anything across all your meetings",
  },
  {
    icon: <Shield className="w-8 h-8 text-white" />,
    label: "E2E Encrypted",
    description: "Military-grade encryption for privacy",
  },
];

// Glass Feature Card Component
const GlassFeatureCard: React.FC<{ feature: FeatureIcon; index: number }> = ({
  feature,
  index,
}) => (
  <GlassEffect
    className="rounded-2xl p-6 hover:p-7 hover:rounded-3xl group"
    style={{
      animationDelay: `${index * 100}ms`,
    }}
  >
    <div className="flex flex-col items-center text-center gap-3">
      <div
        className="p-4 rounded-xl bg-white/10 transition-all duration-500 group-hover:scale-110 group-hover:bg-white/20"
        style={{
          transitionTimingFunction: "cubic-bezier(0.175, 0.885, 0.32, 2.2)",
        }}
      >
        {feature.icon}
      </div>
      <h3 className="text-white font-semibold text-lg font-[family-name:var(--font-space-grotesk)]">
        {feature.label}
      </h3>
      <p className="text-white/60 text-sm font-[family-name:var(--font-space-grotesk)] leading-relaxed">
        {feature.description}
      </p>
    </div>
  </GlassEffect>
);

// Glass Dock for quick feature preview
const FeaturesDock: React.FC = () => (
  <GlassEffect className="rounded-3xl p-4 hover:p-5 hover:rounded-4xl">
    <div className="flex items-center justify-center gap-4 px-2">
      {features.slice(0, 5).map((feature, index) => (
        <div
          key={index}
          className="p-3 rounded-xl bg-white/10 transition-all duration-500 hover:scale-125 hover:bg-white/20 cursor-pointer group relative"
          style={{
            transitionTimingFunction: "cubic-bezier(0.175, 0.885, 0.32, 2.2)",
          }}
        >
          {feature.icon}
          {/* Tooltip */}
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
            <div className="bg-black/80 backdrop-blur-sm text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap font-[family-name:var(--font-space-grotesk)]">
              {feature.label}
            </div>
          </div>
        </div>
      ))}
    </div>
  </GlassEffect>
);

export function LiquidGlassSection() {
  return (
    <section className="relative py-24 md:py-32 overflow-hidden bg-black">
      {/* Glass Filter SVG */}
      <GlassFilter />

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-8">

        {/* Feature Dock - Desktop */}
        <div className="hidden md:flex justify-center mb-16">
          <FeaturesDock />
        </div>

        {/* Feature Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {features.map((feature, index) => (
            <GlassFeatureCard key={index} feature={feature} index={index} />
          ))}
        </div>

        {/* CTA Section */}
        <div className="flex flex-col items-center gap-6">
          <GlassButton>
            <Link
              href="/app"
              className="text-xl text-white font-[family-name:var(--font-space-grotesk)] flex items-center gap-3"
            >
              <span>Start Your First Meeting</span>
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 7l5 5m0 0l-5 5m5-5H6"
                />
              </svg>
            </Link>
          </GlassButton>

          <p className="text-white/40 text-sm font-[family-name:var(--font-space-grotesk)]">
            No credit card required • Free forever for personal use
          </p>
        </div>
      </div>
    </section>
  );
}
