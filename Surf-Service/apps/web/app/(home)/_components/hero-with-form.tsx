"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

const HeroWithForm = () => {
  return (
    <div className="relative min-h-[100dvh] bg-black overflow-hidden">
      {/* Animated gradient orbs */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/4 top-1/4 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.02] blur-[120px] animate-pulse" />
        <div className="absolute right-1/4 bottom-1/4 h-[400px] w-[400px] translate-x-1/2 translate-y-1/2 rounded-full bg-white/[0.015] blur-[100px]" />
      </div>

      {/* Grid overlay */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />

      {/* Hero content */}
      <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-4 sm:px-6 pt-16 sm:pt-20 pb-24 sm:pb-20">
        <div className="w-full max-w-[1200px]">
          {/* Eyebrow with line */}
          <div className="mb-6 sm:mb-12 flex items-center gap-3 sm:gap-4">
            <div className="h-px w-8 sm:w-12 bg-gradient-to-r from-transparent to-white/30" />
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.2em] sm:tracking-[0.3em] text-white/40">
              Now in beta
            </span>
          </div>

          {/* Massive headline */}
          <h1 className="mb-6 sm:mb-8 text-[clamp(2.5rem,10vw,10rem)] font-bold leading-[0.9] sm:leading-[0.85] tracking-[-0.03em] sm:tracking-[-0.04em] text-white">
            Meetings
            <br />
            <span className="text-white/20">that remember</span>
            <br />
            themselves
          </h1>

          {/* Subheadline + CTA row */}
          <div className="flex flex-col gap-6 sm:gap-8 md:flex-row md:items-end md:justify-between">
            <p className="max-w-[320px] sm:max-w-[400px] text-base sm:text-lg leading-relaxed text-white/40">
              AI-powered transcription and summaries. Every word captured. Every action item extracted.
            </p>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
              <Link href="/app" className="w-full sm:w-auto">
                <button className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-2 sm:gap-3 overflow-hidden bg-white px-6 py-3 sm:px-8 sm:py-4 text-sm sm:text-base font-semibold text-black transition-all hover:bg-white/90">
                  <span className="relative z-10">Start for free</span>
                  <ArrowRight className="relative z-10 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>
              </Link>
              <span className="hidden text-sm text-white/20 md:block">No credit card</span>
            </div>
          </div>
        </div>

        {/* Bottom stats bar */}
        <div className="absolute bottom-0 left-0 right-0 border-t border-white/5">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-4 sm:px-6 sm:py-6 md:px-12">
            <div className="flex items-center gap-6 sm:gap-8 md:gap-12">
              <div className="hidden sm:block">
                <div className="text-xl sm:text-2xl font-bold text-white">99.5%</div>
                <div className="text-[10px] sm:text-xs text-white/30">Accuracy</div>
              </div>
              <div className="hidden md:block">
                <div className="text-2xl font-bold text-white">&lt;50ms</div>
                <div className="text-xs text-white/30">Latency</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold text-white">100+</div>
                <div className="text-[10px] sm:text-xs text-white/30">Languages</div>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-white/20">
              <span className="text-xs uppercase tracking-widest">Scroll</span>
              <div className="h-8 w-px bg-gradient-to-b from-white/20 to-transparent" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroWithForm;
