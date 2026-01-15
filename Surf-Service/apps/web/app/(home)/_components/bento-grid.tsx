"use client";

import { Icons } from "@surf/ui/components/icons";
import { ArrowRight, ArrowUpRight, Lock } from "lucide-react";
import Link from "next/link";

const BentoGrid = () => {
  return (
    <>
      {/* Marquee section */}
      <div className="bg-black border-y border-white/5 overflow-hidden">
        <div className="flex animate-marquee whitespace-nowrap py-4">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="flex items-center gap-8 px-4">
              <span className="text-sm font-medium text-white/20">TRANSCRIPTION</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">SUMMARIES</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">ACTION ITEMS</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">100+ LANGUAGES</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">SPEAKER DETECTION</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">REAL-TIME</span>
              <span className="text-white/10">◆</span>
              <span className="text-sm font-medium text-white/20">E2E ENCRYPTED</span>
              <span className="text-white/10">◆</span>
            </div>
          ))}
        </div>
      </div>

      {/* Problem statement */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-6 py-32 md:px-12 md:py-48">
          <div className="relative">
            <div className="pointer-events-none absolute -top-20 left-0 select-none text-[clamp(8rem,25vw,20rem)] font-bold leading-none text-white/[0.02]">
              23h
            </div>

            <div className="relative grid gap-16 md:grid-cols-12">
              <div className="md:col-span-5">
                <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.3em] text-white/30">
                  <span className="h-px w-8 bg-white/20" />
                  The problem
                </span>
              </div>
              <div className="md:col-span-7">
                <p className="text-[clamp(1.75rem,4vw,3rem)] font-medium leading-[1.2] tracking-tight text-white">
                  You spend 23 hours a month in meetings.
                </p>
                <p className="mt-4 text-[clamp(1.75rem,4vw,3rem)] font-medium leading-[1.2] tracking-tight text-white/30">
                  Then another 5 hours writing up what was said. Most of it gets forgotten anyway.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BENTO GRID - Actually good this time */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-6 pb-20 md:px-12">

          {/* Section header */}
          <div className="mb-16">
            <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.3em] text-white/30">
              <span className="h-px w-8 bg-white/20" />
              Features
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-12 md:gap-4">

            {/* Card 1 - The Hero: Transcription */}
            <div className="group relative md:col-span-8 md:row-span-2">
              <div className="relative h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 md:p-12 transition-all duration-500 hover:border-white/20 hover:bg-white/[0.04]">

                {/* Giant background text */}
                <div className="pointer-events-none absolute -right-12 top-1/2 -translate-y-1/2 select-none hidden sm:block">
                  <span className="text-[20rem] font-black leading-none text-white/[0.02] transition-all duration-700 group-hover:text-white/[0.04]">T</span>
                </div>

                <div className="relative z-10 flex h-full flex-col">
                  <div className="flex-1">
                    <p className="mb-3 sm:mb-4 text-xs font-medium uppercase tracking-[0.2em] text-white/30">Transcription</p>
                    <h3 className="mb-3 sm:mb-4 max-w-lg text-2xl sm:text-3xl font-semibold leading-tight text-white md:text-4xl">
                      Every word.<br />Every speaker.<br />Every language.
                    </h3>
                    <p className="max-w-sm text-sm sm:text-base text-white/40">
                      99.5% accuracy across 100+ languages with real-time speaker detection.
                    </p>
                  </div>

                  {/* Minimal transcript preview */}
                  <div className="mt-6 sm:mt-8 space-y-3 sm:space-y-4 border-l-2 border-white/10 pl-4 sm:pl-6">
                    <div className="group/line">
                      <div className="flex items-center gap-2 sm:gap-3 text-xs text-white/30">
                        <span className="font-mono hidden sm:inline">00:14:28</span>
                        <span className="font-mono sm:hidden">00:14</span>
                        <span className="h-px flex-1 bg-white/10" />
                        <span className="font-medium text-white/50">Sarah</span>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-white/70">I think we should move forward with the Q4 launch.</p>
                    </div>
                    <div className="group/line">
                      <div className="flex items-center gap-2 sm:gap-3 text-xs text-white/30">
                        <span className="font-mono hidden sm:inline">00:14:32</span>
                        <span className="font-mono sm:hidden">00:14</span>
                        <span className="h-px flex-1 bg-white/10" />
                        <span className="font-medium text-white/50">Mike</span>
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-white/70">Agreed. The metrics look solid<span className="animate-pulse">|</span></p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2 - Speed */}
            <div className="group relative md:col-span-4">
              <div className="relative h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 transition-all duration-500 hover:border-white/20 hover:bg-white/[0.04]">
                <p className="mb-4 sm:mb-6 text-xs font-medium uppercase tracking-[0.2em] text-white/30">Latency</p>

                <div className="flex items-baseline gap-2">
                  <span className="text-5xl sm:text-7xl font-light tracking-tighter text-white">50</span>
                  <span className="text-xl sm:text-2xl font-light text-white/30">ms</span>
                </div>

                <div className="mt-4 sm:mt-6 flex items-center gap-4">
                  <div className="h-[2px] w-8 bg-white" />
                  <span className="text-sm text-white/40">Real-time</span>
                </div>
              </div>
            </div>

            {/* Card 3 - Languages */}
            <div className="group relative md:col-span-4">
              <div className="relative h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 transition-all duration-500 hover:border-white/20 hover:bg-white/[0.04]">
                <p className="mb-4 sm:mb-6 text-xs font-medium uppercase tracking-[0.2em] text-white/30">Languages</p>

                <div className="flex items-baseline gap-2">
                  <span className="text-5xl sm:text-7xl font-light tracking-tighter text-white">100</span>
                  <span className="text-xl sm:text-2xl font-light text-white/30">+</span>
                </div>

                <div className="mt-4 sm:mt-6 flex flex-wrap gap-2">
                  {['EN', 'ES', 'FR', 'DE', '中文'].map((lang) => (
                    <span key={lang} className="rounded-full border border-white/10 px-2 sm:px-3 py-1 text-xs text-white/50">
                      {lang}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 4 - AI Summary */}
            <div className="group relative md:col-span-7">
              <div className="relative h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 md:p-10 transition-all duration-500 hover:border-white/20 hover:bg-white/[0.04]">

                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6 sm:gap-8">
                  <div className="flex-1">
                    <p className="mb-3 sm:mb-4 text-xs font-medium uppercase tracking-[0.2em] text-white/30">AI Summaries</p>
                    <h3 className="mb-2 sm:mb-3 text-xl sm:text-2xl font-semibold text-white">
                      Meeting ends.<br />Summary appears.
                    </h3>
                    <p className="text-xs sm:text-sm text-white/40">Decisions, action items, and follow-ups. Automatically.</p>
                  </div>

                  <div className="w-full md:w-64 space-y-2 sm:space-y-3">
                    <div className="flex items-center gap-2 sm:gap-3 rounded-lg sm:rounded-xl border border-white/10 bg-white/[0.03] px-3 sm:px-4 py-2 sm:py-3">
                      <div className="h-2 w-2 rounded-full bg-white/60" />
                      <span className="text-xs sm:text-sm text-white/60">Q4 launch approved</span>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 rounded-lg sm:rounded-xl border border-white/10 bg-white/[0.03] px-3 sm:px-4 py-2 sm:py-3">
                      <div className="h-2 w-2 rounded-full bg-white/40" />
                      <span className="text-xs sm:text-sm text-white/60">Budget: $50k allocated</span>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 rounded-lg sm:rounded-xl border border-white/10 bg-white/[0.03] px-3 sm:px-4 py-2 sm:py-3">
                      <div className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="text-xs sm:text-sm text-white/60">@mike: Send deck Friday</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 5 - Search */}
            <div className="group relative md:col-span-5">
              <div className="relative h-full overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 md:p-10 transition-all duration-500 hover:border-white/20 hover:bg-white/[0.04]">
                <p className="mb-3 sm:mb-4 text-xs font-medium uppercase tracking-[0.2em] text-white/30">Search</p>
                <h3 className="mb-4 sm:mb-6 text-xl sm:text-2xl font-semibold text-white">
                  Find anything.<br />Instantly.
                </h3>

                <div className="flex items-center gap-2 sm:gap-4 rounded-xl sm:rounded-2xl border border-white/10 bg-black/50 px-3 sm:px-5 py-3 sm:py-4 transition-all group-hover:border-white/20">
                  <svg className="h-4 w-4 sm:h-5 sm:w-5 text-white/30 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span className="flex-1 text-xs sm:text-sm text-white/30 truncate">What did Sarah say about budget?</span>
                  <kbd className="hidden sm:inline rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-xs text-white/30">⌘K</kbd>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Big statement */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-6 py-32 md:px-12 md:py-48">
          <div className="relative overflow-hidden">
            <h2 className="text-center text-[clamp(2.5rem,8vw,7rem)] font-bold leading-[0.9] tracking-[-0.04em]">
              <span className="text-white">Stop taking notes.</span>
              <br />
              <span className="bg-gradient-to-r from-white/40 via-white/20 to-white/40 bg-clip-text text-transparent">
                Start paying attention.
              </span>
            </h2>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-6 py-32 md:px-12">
          <div className="mb-20">
            <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.3em] text-white/30">
              <span className="h-px w-8 bg-white/20" />
              How it works
            </span>
          </div>

          <div className="grid gap-px bg-white/[0.06] sm:grid-cols-3">
            <div className="group relative bg-black p-6 sm:p-10 md:p-14">
              <span className="absolute right-4 sm:right-6 top-4 sm:top-6 font-mono text-xs text-white/20">01</span>
              <div className="mb-4 sm:mb-8 text-4xl sm:text-6xl font-extralight text-white/10 transition-all duration-500 group-hover:text-white/20">→</div>
              <h3 className="mb-2 sm:mb-3 text-lg sm:text-xl font-semibold text-white">Join</h3>
              <p className="text-xs sm:text-sm text-white/40">One click. No downloads. Works in any browser.</p>
            </div>

            <div className="group relative bg-black p-6 sm:p-10 md:p-14">
              <span className="absolute right-4 sm:right-6 top-4 sm:top-6 font-mono text-xs text-white/20">02</span>
              <div className="mb-4 sm:mb-8 text-4xl sm:text-6xl font-extralight text-white/10 transition-all duration-500 group-hover:text-white/20">◯</div>
              <h3 className="mb-2 sm:mb-3 text-lg sm:text-xl font-semibold text-white">Talk</h3>
              <p className="text-xs sm:text-sm text-white/40">AI transcribes everything. Speaker detection included.</p>
            </div>

            <div className="group relative bg-black p-6 sm:p-10 md:p-14">
              <span className="absolute right-4 sm:right-6 top-4 sm:top-6 font-mono text-xs text-white/20">03</span>
              <div className="mb-4 sm:mb-8 text-4xl sm:text-6xl font-extralight text-white/10 transition-all duration-500 group-hover:text-white/20">✓</div>
              <h3 className="mb-2 sm:mb-3 text-lg sm:text-xl font-semibold text-white">Done</h3>
              <p className="text-xs sm:text-sm text-white/40">Summary delivered. Action items extracted. Instantly.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Security strip */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-6 py-20 md:px-12">
          <div className="flex flex-col items-center gap-8 text-center md:flex-row md:justify-center md:gap-16 md:text-left">
            <div className="flex items-center gap-3">
              <Lock className="h-4 w-4 text-white/30" />
              <span className="text-sm text-white/50">End-to-end encrypted</span>
            </div>
            <div className="hidden h-4 w-px bg-white/10 md:block" />
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-white/50">SOC 2</span>
              <span className="text-sm text-white/30">Type II</span>
            </div>
            <div className="hidden h-4 w-px bg-white/10 md:block" />
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-white/50">GDPR</span>
              <span className="text-sm text-white/30">Compliant</span>
            </div>
          </div>
        </div>
      </div>

      {/* Integrations */}
      <div className="bg-black">
        <div className="border-t border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-6 py-32 md:px-12">
            <div className="mb-16 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div>
                <span className="mb-4 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.3em] text-white/30">
                  <span className="h-px w-8 bg-white/20" />
                  Integrations
                </span>
                <h2 className="text-[clamp(2rem,5vw,3.5rem)] font-bold tracking-tight text-white">
                  Works with your stack
                </h2>
              </div>
              <p className="max-w-[350px] text-white/40">
                Summaries sync where you need them.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 md:grid-cols-6 md:gap-4">
              {[
                { icon: <Icons.google className="h-7 w-7" />, name: "Google" },
                { icon: <Icons.discord className="h-7 w-7" />, name: "Discord" },
                { icon: <Icons.teams className="h-7 w-7" />, name: "Teams" },
                { icon: <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor"><path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/></svg>, name: "Slack" },
                { icon: <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor"><path d="M11.998 0C5.366 0 0 5.367 0 12a11.992 11.992 0 0 0 8.203 11.387c.6.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576A12.001 12.001 0 0 0 24 12c0-6.633-5.366-12-12.002-12z"/></svg>, name: "GitHub" },
                { icon: <svg className="h-7 w-7" viewBox="0 0 24 24" fill="currentColor"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.8956zm16.0993 3.8558L12.6 8.3829l2.02-1.1638a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997z"/></svg>, name: "Notion" },
              ].map((item, i) => (
                <div
                  key={i}
                  className="group relative flex aspect-square flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0a0a0a] text-white/30 transition-all hover:border-white/20 hover:bg-white/[0.03] hover:text-white/60"
                >
                  {item.icon}
                  <span className="absolute bottom-3 text-[10px] font-medium opacity-0 transition-opacity group-hover:opacity-100">
                    {item.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Final CTA */}
      <div className="bg-black">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-20 sm:py-32 md:px-12 md:py-48">
          <div className="relative">
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-[300px] w-[300px] sm:h-[400px] sm:w-[400px] rounded-full bg-white/[0.02] blur-[100px]" />
            </div>

            <div className="relative flex flex-col items-center text-center">
              <span className="mb-6 sm:mb-8 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.3em] text-white/30">
                <span className="h-px w-6 sm:w-8 bg-white/20" />
                Get started
                <span className="h-px w-6 sm:w-8 bg-white/20" />
              </span>

              <h2 className="mb-4 sm:mb-6 text-[clamp(2.5rem,7vw,5rem)] font-bold tracking-[-0.03em] text-white">
                Ready?
              </h2>

              <p className="mb-8 sm:mb-12 max-w-[400px] text-base sm:text-lg text-white/40">
                Free to start. Set up in 30 seconds.
              </p>

              <Link href="/app" className="w-full sm:w-auto">
                <button className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-2 sm:gap-3 rounded-xl bg-white px-8 py-4 sm:px-10 sm:py-5 text-base font-semibold text-black transition-all hover:bg-white/90">
                  Start for free
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-black">
        <div className="border-t border-white/[0.08]">
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-12 sm:py-16 md:px-12">
            <div className="grid gap-8 sm:gap-12 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="mb-3 sm:mb-4 text-xl sm:text-2xl font-bold text-white">surf</div>
                <p className="max-w-[280px] text-xs sm:text-sm text-white/30">
                  AI-native video conferencing. Focus on the conversation.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-6 sm:gap-8 md:col-span-4 md:col-start-8">
                <div>
                  <div className="mb-3 sm:mb-4 text-xs font-medium uppercase tracking-wider text-white/50">Company</div>
                  <div className="space-y-2 sm:space-y-3">
                    <a href="#" className="block text-sm text-white/30 transition-colors hover:text-white/60">Blog</a>
                    <a href="#" className="block text-sm text-white/30 transition-colors hover:text-white/60">Contributors</a>
                    <a href="#" className="block text-sm text-white/30 transition-colors hover:text-white/60">About</a>
                  </div>
                </div>
                <div>
                  <div className="mb-3 sm:mb-4 text-xs font-medium uppercase tracking-wider text-white/50">Product</div>
                  <div className="space-y-2 sm:space-y-3">
                    <a href="#" className="block text-sm text-white/30 transition-colors hover:text-white/60">Roadmap</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-12 sm:mt-16 flex flex-col items-center justify-between gap-4 border-t border-white/5 pt-6 sm:pt-8 md:flex-row">
              <div className="text-xs text-white/20">
                © 2025 Surf. All rights reserved.
              </div>
              <div className="flex items-center gap-6">
                <a href="https://github.com/surf" className="group flex items-center gap-1 text-xs text-white/20 transition-colors hover:text-white/40">
                  GitHub
                  <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </a>
                <a href="#" className="group flex items-center gap-1 text-xs text-white/20 transition-colors hover:text-white/40">
                  Twitter
                  <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
};

export default BentoGrid;
