"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { useTheme } from "next-themes"
import { Sun, Moon, Check, ChevronDown, ArrowRight } from "lucide-react"

const plans = [
  {
    name: "Free",
    tagline: "Get started",
    price: { monthly: 0, annual: 0 },
    features: [
      "5 participants per meeting",
      "40 min meeting limit",
      "720p video quality",
      "Basic AI transcription",
      "7-day transcript history",
      "Screen sharing",
      "Chat & reactions",
      "Community support",
    ],
    cta: "Get Started",
    highlighted: false,
  },
  {
    name: "Pro",
    tagline: "Most popular",
    price: { monthly: 15, annual: 12 },
    features: [
      "50 participants per meeting",
      "Unlimited meeting duration",
      "1080p HD video",
      "Advanced AI transcription",
      "Real-time translation (50+ langs)",
      "AI meeting summaries",
      "Action item detection",
      "Speaker insights & analytics",
      "Calendar integrations",
      "90-day transcript history",
      "Priority email support",
    ],
    cta: "Start Free Trial",
    highlighted: true,
  },
  {
    name: "Enterprise",
    tagline: "For teams",
    price: { monthly: null, annual: null },
    features: [
      "Unlimited participants",
      "4K video quality",
      "Custom AI model training",
      "100+ language support",
      "SSO & SAML authentication",
      "Advanced admin controls",
      "Custom data retention",
      "Dedicated account manager",
      "99.99% uptime SLA",
      "On-premise deployment",
      "24/7 phone support",
    ],
    cta: "Contact Sales",
    highlighted: false,
  },
]

const faqs = [
  {
    q: "Can I switch plans at any time?",
    a: "Yes, you can upgrade or downgrade your plan at any time. Changes take effect immediately, and we'll prorate any charges."
  },
  {
    q: "What happens when I exceed my plan limits?",
    a: "We'll notify you when you're approaching your limits. You can upgrade your plan or we'll gracefully limit features until the next billing cycle."
  },
  {
    q: "Do you offer discounts for nonprofits or education?",
    a: "Yes! We offer 50% off for verified nonprofits and educational institutions. Contact our sales team to learn more."
  },
  {
    q: "Is there a free trial for paid plans?",
    a: "Yes, all paid plans come with a 14-day free trial. No credit card required to start."
  },
  {
    q: "Is my data secure?",
    a: "Absolutely. All meetings are end-to-end encrypted. We're SOC 2 Type II certified and GDPR compliant."
  },
]

export default function PricingPage() {
  const [isAnnual, setIsAnnual] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const { theme, setTheme } = useTheme()

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const isDark = mounted && theme === "dark"

  return (
    <div className="min-h-screen relative bg-black">
      {/* Background Images - Desktop */}
      <div className="fixed inset-0 z-0 hidden md:block">
        <Image
          src="/images/pricing.avif"
          alt=""
          fill
          className={`object-cover transition-opacity duration-500 ${isDark ? "opacity-0" : "opacity-100"}`}
          priority
        />
        <Image
          src="/images/dpricing.avif"
          alt=""
          fill
          className={`object-cover transition-opacity duration-500 ${isDark ? "opacity-100" : "opacity-0"}`}
          priority
        />
      </div>

      {/* Background Images - Mobile */}
      <div className="fixed inset-0 z-0 md:hidden">
        <Image
          src="/images/mpricing.avif"
          alt=""
          fill
          className={`object-cover transition-opacity duration-500 ${isDark ? "opacity-0" : "opacity-100"}`}
          priority
        />
        <Image
          src="/images/mdpricing.avif"
          alt=""
          fill
          className={`object-cover transition-opacity duration-500 ${isDark ? "opacity-100" : "opacity-0"}`}
          priority
        />
      </div>

      {/* Scrolled Nav */}
      <div
        className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 transition-all duration-500 ${isScrolled ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        <div className={`backdrop-blur-2xl border rounded-full px-3 sm:px-4 md:px-6 py-2 sm:py-3 flex items-center gap-2 sm:gap-4 md:gap-6 ${
          isDark
            ? "bg-black/60 border-white/10"
            : "bg-white/70 border-black/10 shadow-lg"
        }`}>
          <Link href="/home" className={`font-bold text-base sm:text-lg font-[family-name:var(--font-bebas)] tracking-wider ${isDark ? "text-white" : "text-black"}`}>SURF</Link>
          <div className={`h-4 w-px hidden sm:block ${isDark ? "bg-white/20" : "bg-black/20"}`} />
          <Link href="/home" className={`transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block ${isDark ? "text-white/50 hover:text-white" : "text-black/50 hover:text-black"}`}>Home</Link>
          <Link href="/pricing" className={`transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block ${isDark ? "text-white" : "text-black"}`}>Pricing</Link>
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all ${
              isDark
                ? "bg-white/10 text-white/70 hover:text-white hover:bg-white/20"
                : "bg-black/10 text-black/70 hover:text-black hover:bg-black/20"
            }`}
            aria-label="Toggle theme"
          >
            {mounted && (isDark ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />)}
          </button>
          <Link href="/app" className={`rounded-full px-3 sm:px-4 md:px-5 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-all font-[family-name:var(--font-space-grotesk)] ${
            isDark
              ? "bg-white text-black hover:bg-white/90"
              : "bg-black text-white hover:bg-black/90"
          }`}>
            Dashboard
          </Link>
        </div>
      </div>

      {/* Initial Nav */}
      <div
        className={`fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 py-4 sm:py-6 transition-all duration-300 ${isScrolled ? "opacity-0 pointer-events-none" : "opacity-100"}`}
      >
        <div className="flex justify-between items-center max-w-7xl mx-auto">
          <Link href="/home" className={`font-bold text-xl sm:text-2xl font-[family-name:var(--font-bebas)] tracking-wider ${isDark ? "text-white" : "text-white"}`}>SURF</Link>
          <div className="flex items-center gap-3 sm:gap-4 md:gap-6">
            <Link href="/home" className={`transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block ${isDark ? "text-white/50 hover:text-white" : "text-white/70 hover:text-white"}`}>Home</Link>
            <Link href="/pricing" className="text-white text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Pricing</Link>
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 transition-all border border-white/10"
              aria-label="Toggle theme"
            >
              {mounted && (isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />)}
            </button>
            <Link href="/app" className="bg-white text-black rounded-full px-3 sm:px-4 md:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium hover:bg-white/90 transition-all font-[family-name:var(--font-space-grotesk)]">
              Dashboard
            </Link>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 pt-24 sm:pt-32 pb-16 sm:pb-20">
        {/* Hero */}
        <div className="text-center mb-8 sm:mb-12 px-4 sm:px-6">
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
            PRICING
          </h1>
          <p className="text-base sm:text-lg text-white/60 font-[family-name:var(--font-space-grotesk)] max-w-md mx-auto">
            Simple pricing. No hidden fees.
          </p>
        </div>

        {/* Billing Toggle */}
        <div className="flex justify-center mb-10 sm:mb-16 px-4 sm:px-6">
          <div className="relative bg-black/60 backdrop-blur-xl border border-white/20 rounded-full p-1 sm:p-1.5 flex shadow-lg">
            <button
              onClick={() => setIsAnnual(false)}
              className={`relative z-10 px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium font-[family-name:var(--font-space-grotesk)] transition-all duration-300 ${
                !isAnnual
                  ? 'bg-white text-black shadow-md'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setIsAnnual(true)}
              className={`relative z-10 px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium font-[family-name:var(--font-space-grotesk)] transition-all duration-300 flex items-center gap-1.5 sm:gap-2 ${
                isAnnual
                  ? 'bg-white text-black shadow-md'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Annual
              <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-emerald-500 text-white">
                -20%
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 mb-16 sm:mb-24">
          <div className="grid grid-cols-1 gap-4 items-start max-w-md mx-auto">
            {plans.filter((plan) => plan.name === "Free").map((plan) => (
              <div
                key={plan.name}
                className="relative group"
              >
                <div className={`relative h-full rounded-2xl border transition-all duration-300 backdrop-blur-xl ${
                  plan.highlighted
                    ? 'bg-black/70 border-white/40 shadow-2xl shadow-black/20'
                    : 'bg-black/50 border-white/20 hover:bg-black/60 hover:border-white/30'
                }`}>
                  {/* Tagline */}
                  {plan.highlighted && (
                    <div className="absolute -top-3 left-6">
                      <span className="bg-white text-black text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider font-[family-name:var(--font-space-grotesk)] shadow-md">
                        {plan.tagline}
                      </span>
                    </div>
                  )}

                  <div className="p-5 sm:p-6">
                    {/* Plan Name */}
                    <h3 className="text-lg sm:text-xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-1">
                      {plan.name.toUpperCase()}
                    </h3>

                    {/* Price */}
                    <div className="mb-5 sm:mb-6">
                      {plan.price.monthly !== null ? (
                        <div className="flex items-baseline gap-1">
                          <span className="text-4xl sm:text-5xl font-bold text-white font-[family-name:var(--font-bebas)]">
                            ${isAnnual ? plan.price.annual : plan.price.monthly}
                          </span>
                          <span className="text-white/50 text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">
                            /mo
                          </span>
                        </div>
                      ) : (
                        <span className="text-4xl sm:text-5xl font-bold text-white font-[family-name:var(--font-bebas)]">
                          Custom
                        </span>
                      )}
                      {isAnnual && plan.price.monthly !== null && plan.price.monthly > 0 && (
                        <p className="text-emerald-400 text-[11px] sm:text-xs font-[family-name:var(--font-space-grotesk)] mt-1">
                          Save ${(plan.price.monthly - plan.price.annual) * 12}/year
                        </p>
                      )}
                    </div>

                    {/* CTA */}
                    <Link
                      href={plan.name === "Enterprise" ? "/contact" : "/app"}
                      className={`group/btn flex items-center justify-center gap-2 w-full py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-medium transition-all duration-300 font-[family-name:var(--font-space-grotesk)] mb-5 sm:mb-6 ${
                        plan.highlighted
                          ? 'bg-white text-black hover:bg-white/90 shadow-lg'
                          : 'bg-white/20 text-white hover:bg-white/30 border border-white/20'
                      }`}
                    >
                      {plan.cta}
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover/btn:translate-x-0.5 transition-transform" />
                    </Link>

                    {/* Features */}
                    <div className="space-y-2.5 sm:space-y-3">
                      {plan.features.map((feature, i) => (
                        <div key={i} className="flex items-start gap-2 sm:gap-2.5">
                          <div className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            plan.highlighted ? 'bg-white/20' : 'bg-white/10'
                          }`}>
                            <Check className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-white" />
                          </div>
                          <span className="text-white/90 text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">
                            {feature}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Section */}
        <div className="max-w-2xl mx-auto px-4 sm:px-6 mb-16 sm:mb-24">
          <h2 className="text-2xl sm:text-3xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider text-center mb-6 sm:mb-8">
            FAQ
          </h2>

          <div className="space-y-2">
            {faqs.map((faq, i) => (
              <div
                key={i}
                className="bg-black/50 backdrop-blur-xl border border-white/20 rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between p-3 sm:p-4 text-left"
                >
                  <span className="text-white text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/60 shrink-0 ml-3 sm:ml-4 transition-transform duration-200 ${openFaq === i ? 'rotate-180' : ''}`}
                  />
                </button>
                <div
                  className={`overflow-hidden transition-all duration-200 ${
                    openFaq === i ? 'max-h-40' : 'max-h-0'
                  }`}
                >
                  <p className="text-white/70 text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] px-3 sm:px-4 pb-3 sm:pb-4">
                    {faq.a}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="max-w-xl mx-auto px-4 sm:px-6 text-center">
          <div className="bg-black/50 backdrop-blur-xl border border-white/20 rounded-2xl p-6 sm:p-8">
            <h2 className="text-xl sm:text-2xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-2 sm:mb-3">
              READY TO GET STARTED?
            </h2>
            <p className="text-white/70 text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] mb-5 sm:mb-6">
              Join thousands of teams using Surf.
            </p>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 bg-white text-black px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-medium hover:bg-white/90 transition-all font-[family-name:var(--font-space-grotesk)] shadow-lg"
            >
              Start Free Trial
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-16 sm:mt-24 border-t border-white/10 pt-6 sm:pt-8">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-3">
              <span className="text-white font-bold font-[family-name:var(--font-bebas)] tracking-wider">SURF</span>
              <span className="text-white/30 text-xs font-[family-name:var(--font-space-grotesk)]">
                © {new Date().getFullYear()}
              </span>
            </div>
            <div className="flex gap-6 text-xs">
              <Link href="/privacy" className="text-white/30 hover:text-white/60 transition-colors font-[family-name:var(--font-space-grotesk)]">Privacy</Link>
              <Link href="/terms" className="text-white/30 hover:text-white/60 transition-colors font-[family-name:var(--font-space-grotesk)]">Terms</Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
