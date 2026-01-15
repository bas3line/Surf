"use client"

import Link from "next/link"
import { Video, Shield, Zap, Globe, Users, Sparkles } from "lucide-react"

const features = [
  {
    icon: <Video className="w-6 h-6" />,
    title: "Crystal Clear Video",
    description: "HD video and audio powered by WebRTC for the best meeting experience.",
  },
  {
    icon: <Shield className="w-6 h-6" />,
    title: "Secure by Design",
    description: "End-to-end encryption and enterprise-grade security for all your meetings.",
  },
  {
    icon: <Zap className="w-6 h-6" />,
    title: "Lightning Fast",
    description: "Optimized for performance. Join meetings instantly, no downloads required.",
  },
  {
    icon: <Globe className="w-6 h-6" />,
    title: "Works Everywhere",
    description: "Browser-based solution that works on any device, anywhere in the world.",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Team Collaboration",
    description: "Built-in chat, whiteboard, polls, and screen sharing for seamless collaboration.",
  },
  {
    icon: <Sparkles className="w-6 h-6" />,
    title: "AI-Powered",
    description: "Smart transcription, meeting summaries, and action items powered by AI.",
  },
]

const stats = [
  { value: "99.9%", label: "Uptime" },
  { value: "50+", label: "Countries" },
  { value: "10K+", label: "Meetings/Month" },
  { value: "<100ms", label: "Latency" },
]

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background relative">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 md:px-8 py-4 sm:py-6 flex justify-between items-center bg-background/80 backdrop-blur-md border-b border-border">
        <Link href="/home" className="text-foreground font-bold text-xl sm:text-2xl font-[family-name:var(--font-bebas)] tracking-wider">
          SURF
        </Link>
        <div className="flex items-center gap-3 sm:gap-4 md:gap-8">
          <Link href="/home" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Home</Link>
          <Link href="/about" className="text-foreground hover:text-foreground/70 transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">About</Link>
          <Link href="/pricing" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block">Pricing</Link>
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
              ABOUT SURF
            </h1>
            <p className="text-base sm:text-lg md:text-xl text-muted-foreground font-[family-name:var(--font-space-grotesk)] max-w-2xl mx-auto">
              We're building the future of video communication. Simple, secure, and powered by AI.
            </p>
          </div>
        </div>

        {/* Mission */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-4xl mx-auto">
            <div className="bg-card border border-border rounded-2xl p-6 sm:p-10">
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-4 sm:mb-6">
                OUR MISSION
              </h2>
              <p className="text-muted-foreground text-base sm:text-lg font-[family-name:var(--font-space-grotesk)] leading-relaxed mb-6">
                We believe that great communication shouldn't be complicated. Surf was born from the frustration of dealing with bloated, slow, and expensive video conferencing tools.
              </p>
              <p className="text-muted-foreground text-base sm:text-lg font-[family-name:var(--font-space-grotesk)] leading-relaxed">
                Our mission is to make video meetings simple, fast, and accessible to everyone. We're leveraging the latest in AI technology to make your meetings more productive, while keeping your data secure and private.
              </p>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-4xl mx-auto">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {stats.map((stat, index) => (
                <div
                  key={index}
                  className="bg-card border border-border rounded-2xl p-6 text-center"
                >
                  <div className="text-3xl sm:text-4xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-1">
                    {stat.value}
                  </div>
                  <div className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider text-center mb-8 sm:mb-12">
              WHY SURF?
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {features.map((feature, index) => (
                <div
                  key={index}
                  className="bg-card border border-border rounded-2xl p-6 transition-all hover:border-border/80"
                >
                  <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-4 text-muted-foreground">
                    {feature.icon}
                  </div>
                  <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                    {feature.title.toUpperCase()}
                  </h3>
                  <p className="text-sm text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Values */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider text-center mb-8 sm:mb-12">
              OUR VALUES
            </h2>
            <div className="space-y-4">
              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  PRIVACY FIRST
                </h3>
                <p className="text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  Your data belongs to you. We don't sell your data, and we never will. All meetings are encrypted end-to-end.
                </p>
              </div>
              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  SIMPLICITY
                </h3>
                <p className="text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  Great software doesn't need to be complicated. We focus on what matters and remove the rest.
                </p>
              </div>
              <div className="bg-card border border-border rounded-2xl p-6">
                <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  TRANSPARENCY
                </h3>
                <p className="text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  We believe in open communication. Check out our roadmap to see what we're building next.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-2xl mx-auto">
            <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 text-center">
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3">
                READY TO TRY SURF?
              </h2>
              <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-6">
                Start hosting better meetings today. No credit card required.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Link
                  href="/app"
                  className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]"
                >
                  Get Started Free
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center gap-2 bg-muted text-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-muted/80 transition-all font-[family-name:var(--font-space-grotesk)] border border-border"
                >
                  Contact Us
                </Link>
              </div>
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
