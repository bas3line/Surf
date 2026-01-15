"use client"

import Link from "next/link"
import { Check, Clock, Sparkles, Zap, Shield, Globe, Brain, Users } from "lucide-react"

type RoadmapItem = {
  title: string
  description: string
  status: "completed" | "in-progress" | "planned"
  quarter: string
  icon: React.ReactNode
}

const roadmapItems: RoadmapItem[] = [
  {
    title: "Core Video Calling",
    description: "HD video & audio with WebRTC, screen sharing, and real-time chat during calls.",
    status: "completed",
    quarter: "Q4 2024",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    title: "Contact Management",
    description: "Add contacts, send invitations, and manage your network of connections.",
    status: "completed",
    quarter: "Q4 2024",
    icon: <Users className="w-5 h-5" />,
  },
  {
    title: "Meeting Scheduling",
    description: "Schedule meetings in advance with email invitations and calendar integration.",
    status: "completed",
    quarter: "Q4 2024",
    icon: <Clock className="w-5 h-5" />,
  },
  {
    title: "Call Recording",
    description: "Record your meetings and access them later for review or sharing.",
    status: "completed",
    quarter: "Q1 2025",
    icon: <Shield className="w-5 h-5" />,
  },
  {
    title: "AI Transcription",
    description: "Real-time transcription powered by AI for accessibility and note-taking.",
    status: "in-progress",
    quarter: "Q1 2025",
    icon: <Brain className="w-5 h-5" />,
  },
  {
    title: "AI Meeting Summaries",
    description: "Automatic meeting summaries with key points and action items extracted by AI.",
    status: "in-progress",
    quarter: "Q1 2025",
    icon: <Sparkles className="w-5 h-5" />,
  },
  {
    title: "Whiteboard Collaboration",
    description: "Real-time collaborative whiteboard for brainstorming during calls.",
    status: "completed",
    quarter: "Q1 2025",
    icon: <Globe className="w-5 h-5" />,
  },
  {
    title: "Polls & Voting",
    description: "Create polls during meetings to gather quick feedback from participants.",
    status: "completed",
    quarter: "Q1 2025",
    icon: <Users className="w-5 h-5" />,
  },
  {
    title: "Mobile Apps",
    description: "Native iOS and Android apps for calls on the go.",
    status: "planned",
    quarter: "Q2 2025",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    title: "Calendar Sync",
    description: "Two-way sync with Google Calendar, Outlook, and Apple Calendar.",
    status: "planned",
    quarter: "Q2 2025",
    icon: <Clock className="w-5 h-5" />,
  },
  {
    title: "Enterprise SSO",
    description: "Single Sign-On with SAML, OIDC, and popular identity providers.",
    status: "planned",
    quarter: "Q2 2025",
    icon: <Shield className="w-5 h-5" />,
  },
  {
    title: "API & Webhooks",
    description: "Developer API for integrations and webhooks for automation.",
    status: "planned",
    quarter: "Q3 2025",
    icon: <Globe className="w-5 h-5" />,
  },
]

const statusStyles = {
  completed: {
    bg: "bg-green-500/10",
    border: "border-green-500/30",
    text: "text-green-500",
    label: "Completed",
    icon: <Check className="w-4 h-4" />,
  },
  "in-progress": {
    bg: "bg-amber-500/10",
    border: "border-amber-500/30",
    text: "text-amber-500",
    label: "In Progress",
    icon: <Clock className="w-4 h-4" />,
  },
  planned: {
    bg: "bg-blue-500/10",
    border: "border-blue-500/30",
    text: "text-blue-500",
    label: "Planned",
    icon: <Sparkles className="w-4 h-4" />,
  },
}

export default function RoadmapPage() {
  const completedCount = roadmapItems.filter((item) => item.status === "completed").length
  const inProgressCount = roadmapItems.filter((item) => item.status === "in-progress").length
  const plannedCount = roadmapItems.filter((item) => item.status === "planned").length

  return (
    <div className="min-h-screen bg-background relative">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 md:px-8 py-4 sm:py-6 flex justify-between items-center bg-background/80 backdrop-blur-md border-b border-border">
        <Link href="/home" className="text-foreground font-bold text-xl sm:text-2xl font-[family-name:var(--font-bebas)] tracking-wider">
          SURF
        </Link>
        <div className="flex items-center gap-3 sm:gap-4 md:gap-8">
          <Link href="/home" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Home</Link>
          <Link href="/pricing" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Pricing</Link>
          <Link href="/roadmap" className="text-foreground hover:text-foreground/70 transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block">Roadmap</Link>
          <Link href="/app" className="bg-primary text-primary-foreground rounded-full px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]">
            Dashboard
          </Link>
        </div>
      </nav>

      {/* Content */}
      <div className="relative z-10">
        {/* Hero */}
        <div className="pt-24 sm:pt-32 pb-10 sm:pb-16 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-4 sm:mb-6">
              ROADMAP
            </h1>
            <p className="text-base sm:text-lg md:text-xl text-muted-foreground font-[family-name:var(--font-space-grotesk)] max-w-2xl mx-auto mb-8">
              See what we're building and what's coming next. Our roadmap is driven by your feedback.
            </p>

            {/* Stats */}
            <div className="flex flex-wrap justify-center gap-4 sm:gap-8">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500" />
                <span className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  {completedCount} Completed
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-500" />
                <span className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  {inProgressCount} In Progress
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-blue-500" />
                <span className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  {plannedCount} Planned
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Roadmap Grid */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-5xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {roadmapItems.map((item, index) => {
                const style = statusStyles[item.status]
                return (
                  <div
                    key={index}
                    className={`relative bg-card border ${style.border} rounded-2xl p-5 sm:p-6 transition-all hover:border-border`}
                  >
                    {/* Status Badge */}
                    <div className={`absolute top-4 right-4 flex items-center gap-1.5 px-2.5 py-1 rounded-full ${style.bg}`}>
                      <span className={style.text}>{style.icon}</span>
                      <span className={`text-xs font-medium ${style.text} font-[family-name:var(--font-space-grotesk)]`}>
                        {style.label}
                      </span>
                    </div>

                    {/* Icon */}
                    <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center mb-4 text-muted-foreground">
                      {item.icon}
                    </div>

                    {/* Content */}
                    <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                      {item.title.toUpperCase()}
                    </h3>
                    <p className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)] mb-4">
                      {item.description}
                    </p>

                    {/* Quarter */}
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                        {item.quarter}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-2xl mx-auto">
            <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 text-center">
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3">
                HAVE A FEATURE REQUEST?
              </h2>
              <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-6">
                We'd love to hear your ideas. Let us know what features would make Surf better for you.
              </p>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]"
              >
                Submit Feature Request
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </Link>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-border px-4 sm:px-6 py-6 sm:py-8">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
            <span className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">
              © {new Date().getFullYear()} Surf. All rights reserved.
            </span>
            <div className="flex gap-4 sm:gap-6">
              <Link href="/privacy" className="text-muted-foreground hover:text-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Privacy</Link>
              <Link href="/terms" className="text-muted-foreground hover:text-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Terms</Link>
              <Link href="/contact" className="text-muted-foreground hover:text-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Contact</Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
