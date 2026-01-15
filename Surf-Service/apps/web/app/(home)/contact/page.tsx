"use client"

import { useState } from "react"
import Link from "next/link"
import { Loader2, CheckCircle, AlertCircle } from "lucide-react"

type FormStatus = "idle" | "loading" | "success" | "error"

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    subject: "general",
    message: "",
  })
  const [status, setStatus] = useState<FormStatus>("idle")
  const [errorMessage, setErrorMessage] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("loading")
    setErrorMessage("")

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/email/contact-form`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to send message")
      }

      setStatus("success")
      setFormData({
        name: "",
        email: "",
        company: "",
        subject: "general",
        message: "",
      })
    } catch (err) {
      setStatus("error")
      setErrorMessage(err instanceof Error ? err.message : "Something went wrong")
    }
  }

  const isFormValid = formData.name && formData.email && formData.message.length >= 10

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
          <Link href="/contact" className="text-foreground hover:text-foreground/70 transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block">Contact</Link>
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
              GET IN TOUCH
            </h1>
            <p className="text-base sm:text-lg md:text-xl text-muted-foreground font-[family-name:var(--font-space-grotesk)] max-w-2xl mx-auto">
              Have a question, feedback, or want to learn more about Surf for your team? We'd love to hear from you.
            </p>
          </div>
        </div>

        {/* Contact Form & Info */}
        <div className="px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-16">
            {/* Form */}
            <div className="bg-card border border-border rounded-2xl p-5 sm:p-8">
              {status === "success" ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-4">
                    <CheckCircle className="w-8 h-8 text-green-500" />
                  </div>
                  <h3 className="text-xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                    MESSAGE SENT!
                  </h3>
                  <p className="text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)] mb-6">
                    Thank you for reaching out. We'll get back to you within 24 hours.
                  </p>
                  <button
                    onClick={() => setStatus("idle")}
                    className="text-sm text-primary hover:text-primary/80 font-[family-name:var(--font-space-grotesk)] underline underline-offset-4"
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
                  {status === "error" && (
                    <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20">
                      <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                      <p className="text-sm text-red-500 font-[family-name:var(--font-space-grotesk)]">
                        {errorMessage}
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-1.5 sm:mb-2">
                      Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-foreground font-[family-name:var(--font-space-grotesk)] focus:outline-none focus:border-primary transition-colors placeholder:text-muted-foreground"
                      placeholder="Your name"
                      required
                      disabled={status === "loading"}
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-1.5 sm:mb-2">
                      Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-foreground font-[family-name:var(--font-space-grotesk)] focus:outline-none focus:border-primary transition-colors placeholder:text-muted-foreground"
                      placeholder="you@company.com"
                      required
                      disabled={status === "loading"}
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-1.5 sm:mb-2">
                      Company (optional)
                    </label>
                    <input
                      type="text"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-foreground font-[family-name:var(--font-space-grotesk)] focus:outline-none focus:border-primary transition-colors placeholder:text-muted-foreground"
                      placeholder="Your company"
                      disabled={status === "loading"}
                    />
                  </div>

                  <div>
                    <label className="block text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-1.5 sm:mb-2">
                      Subject <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-foreground font-[family-name:var(--font-space-grotesk)] focus:outline-none focus:border-primary transition-colors"
                      disabled={status === "loading"}
                    >
                      <option value="general" className="bg-background">General Inquiry</option>
                      <option value="sales" className="bg-background">Sales / Enterprise</option>
                      <option value="support" className="bg-background">Technical Support</option>
                      <option value="partnership" className="bg-background">Partnership</option>
                      <option value="press" className="bg-background">Press / Media</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-1.5 sm:mb-2">
                      Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      rows={4}
                      className="w-full bg-muted/50 border border-border rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 text-sm sm:text-base text-foreground font-[family-name:var(--font-space-grotesk)] focus:outline-none focus:border-primary transition-colors resize-none placeholder:text-muted-foreground"
                      placeholder="How can we help? (min 10 characters)"
                      required
                      minLength={10}
                      disabled={status === "loading"}
                    />
                    <p className="text-xs text-muted-foreground mt-1 font-[family-name:var(--font-space-grotesk)]">
                      {formData.message.length}/10 characters minimum
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={status === "loading" || !isFormValid}
                    className="w-full bg-primary text-primary-foreground py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {status === "loading" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      "Send Message"
                    )}
                  </button>
                </form>
              )}
            </div>

            {/* Contact Info */}
            <div className="space-y-4 sm:space-y-8">
              <div className="bg-card border border-border rounded-2xl p-5 sm:p-8">
                <h3 className="text-lg sm:text-xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-4 sm:mb-6">
                  QUICK CONTACT
                </h3>
                <div className="space-y-3 sm:space-y-4">
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-muted border border-border flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Email</p>
                      <a href="mailto:hi@surf.live" className="text-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] hover:text-foreground/70 transition-colors">
                        hi@surf.live
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-muted border border-border flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                      </svg>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">GitHub</p>
                      <a href="https://github.com/surf-io" target="_blank" rel="noopener noreferrer" className="text-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] hover:text-foreground/70 transition-colors">
                        @surf-io
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-muted border border-border flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                      </svg>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">X (Twitter)</p>
                      <a href="https://x.com/surfmeet" target="_blank" rel="noopener noreferrer" className="text-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] hover:text-foreground/70 transition-colors">
                        @surfmeet
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-2xl p-5 sm:p-8">
                <h3 className="text-lg sm:text-xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                  RESPONSE TIME
                </h3>
                <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)]">
                  We typically respond within 24 hours on business days.
                </p>
              </div>

              <div className="bg-card border border-border rounded-2xl p-5 sm:p-8">
                <h3 className="text-lg sm:text-xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                  ENTERPRISE?
                </h3>
                <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-4">
                  Looking for custom solutions for your organization?
                </p>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 font-[family-name:var(--font-space-grotesk)]"
                >
                  View Enterprise Plans
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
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
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
