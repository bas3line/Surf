"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import Link from "next/link"
import Image from "next/image"
import { useTheme } from "next-themes"
import { LiquidButton } from "@surf/ui/components/liquid-glass-button"
import { Icons } from "@surf/ui/components/icons"
import { Sun, Moon } from "lucide-react"


const translations = [
  {
    speaker: "Sarah Chen",
    initials: "SC",
    color: "from-violet-500 to-purple-600",
    original: "We need to finalize the Q4 roadmap by Friday",
    langs: [
      { code: "JA", text: "金曜日までにQ4ロードマップを確定する必要があります", confidence: 98 },
      { code: "ES", text: "Necesitamos finalizar la hoja de ruta del Q4 para el viernes", confidence: 99 },
      { code: "DE", text: "Wir müssen die Q4-Roadmap bis Freitag fertigstellen", confidence: 97 },
    ]
  },
  {
    speaker: "James Davidson",
    initials: "JD",
    color: "from-blue-500 to-cyan-600",
    original: "Let's schedule a sync with the Tokyo team",
    langs: [
      { code: "JA", text: "東京チームとの同期をスケジュールしましょう", confidence: 99 },
      { code: "KO", text: "도쿄 팀과 미팅을 잡읍시다", confidence: 96 },
      { code: "ZH", text: "让我们安排与东京团队的同步会议", confidence: 98 },
    ]
  },
  {
    speaker: "Maria Garcia",
    initials: "MG",
    color: "from-pink-500 to-rose-600",
    original: "The new feature is ready for testing",
    langs: [
      { code: "FR", text: "La nouvelle fonctionnalité est prête pour les tests", confidence: 99 },
      { code: "PT", text: "O novo recurso está pronto para testes", confidence: 97 },
      { code: "IT", text: "La nuova funzionalità è pronta per il test", confidence: 98 },
    ]
  },
]

export function HeroSection() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [currentTranslation, setCurrentTranslation] = useState(0)
  const [displayedOriginal, setDisplayedOriginal] = useState("")
  const [displayedTranslations, setDisplayedTranslations] = useState<string[]>(["", "", ""])
  const [phase, setPhase] = useState<"typing" | "translating" | "done">("typing")
  const [latency, setLatency] = useState(48)
  const [audioLevels, setAudioLevels] = useState<number[]>([0.3, 0.5, 0.4, 0.6, 0.3, 0.7, 0.4, 0.5])
  const [processingLang, setProcessingLang] = useState<number | null>(null)
  const [mounted, setMounted] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const scrollTrackRef = useRef<HTMLDivElement>(null)
  const { theme, setTheme } = useTheme()

  const currentTranslationData = translations[currentTranslation] ?? translations[0]!

  // Wait for component to mount to avoid hydration mismatch
  useEffect(() => {
    setMounted(true)
  }, [])

  // Hide default scrollbar when using penguin scrollbar
  useEffect(() => {
    document.documentElement.classList.add('hide-scrollbar')
    document.body.classList.add('hide-scrollbar')

    return () => {
      document.documentElement.classList.remove('hide-scrollbar')
      document.body.classList.remove('hide-scrollbar')
    }
  }, [])

  // Rotate through translations
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTranslation((prev) => (prev + 1) % translations.length)
      setDisplayedOriginal("")
      setDisplayedTranslations(["", "", ""])
      setPhase("typing")
      setProcessingLang(null)
      // Random latency between 38-62ms
      setLatency(Math.floor(Math.random() * 25) + 38)
    }, 6000)
    return () => clearInterval(interval)
  }, [])

  // Realistic audio level animation when speaking
  useEffect(() => {
    if (phase === "typing") {
      const interval = setInterval(() => {
        setAudioLevels(prev => prev.map(() => 0.2 + Math.random() * 0.8))
      }, 100)
      return () => clearInterval(interval)
    } else {
      setAudioLevels([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1])
    }
  }, [phase])

  // Fluctuating latency for realism
  useEffect(() => {
    const interval = setInterval(() => {
      setLatency(prev => {
        const change = Math.floor(Math.random() * 7) - 3 // -3 to +3
        return Math.max(35, Math.min(65, prev + change))
      })
    }, 500)
    return () => clearInterval(interval)
  }, [])

  // Typing effect for original text
  useEffect(() => {
    const current = translations[currentTranslation]
    if (!current) return
    if (phase === "typing" && displayedOriginal.length < current.original.length) {
      const timeout = setTimeout(() => {
        setDisplayedOriginal(current.original.slice(0, displayedOriginal.length + 1))
      }, 30)
      return () => clearTimeout(timeout)
    } else if (phase === "typing" && displayedOriginal.length === current.original.length) {
      setTimeout(() => setPhase("translating"), 300)
    }
  }, [displayedOriginal, phase, currentTranslation])

  // Typing effect for translations (all at once, staggered)
  useEffect(() => {
    const current = translations[currentTranslation]
    if (!current) return
    if (phase === "translating") {
      const maxLen = Math.max(...current.langs.map(l => l.text.length))
      const currentLen = Math.max(...displayedTranslations.map(t => t.length))

      if (currentLen < maxLen) {
        const timeout = setTimeout(() => {
          setDisplayedTranslations(
            current.langs.map((lang, i) => lang.text.slice(0, (displayedTranslations[i]?.length ?? 0) + 1))
          )
        }, 20)
        return () => clearTimeout(timeout)
      } else {
        setPhase("done")
      }
    }
  }, [displayedTranslations, phase, currentTranslation])

  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 50
      setIsScrolled(scrolled)

      // Calculate scroll progress (only update if not dragging to avoid conflicts)
      if (!isDragging) {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
        const progress = scrollHeight > 0 ? (window.scrollY / scrollHeight) * 100 : 0
        setScrollProgress(progress)
      }
    }

    window.addEventListener("scroll", handleScroll)
    handleScroll()
    return () => window.removeEventListener("scroll", handleScroll)
  }, [isDragging])

  // Handle penguin drag
  const handleDrag = useCallback((clientX: number) => {
    if (!scrollTrackRef.current) return

    const track = scrollTrackRef.current
    const rect = track.getBoundingClientRect()
    const x = clientX - rect.left
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100))

    setScrollProgress(percentage)

    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
    const scrollY = (percentage / 100) * scrollHeight
    window.scrollTo({ top: scrollY, behavior: 'auto' })
  }, [])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    handleDrag(e.clientX)
  }, [handleDrag])

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging) {
      handleDrag(e.clientX)
    }
  }, [isDragging, handleDrag])

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
  }, [])

  // Touch handlers for mobile
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    setIsDragging(true)
    if (e.touches[0]) {
      handleDrag(e.touches[0].clientX)
    }
  }, [handleDrag])

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (isDragging && e.touches[0]) {
      handleDrag(e.touches[0].clientX)
    }
  }, [isDragging, handleDrag])

  const handleTouchEnd = useCallback(() => {
    setIsDragging(false)
  }, [])

  // Add/remove global event listeners for drag
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove)
      window.addEventListener('mouseup', handleMouseUp)
      window.addEventListener('touchmove', handleTouchMove)
      window.addEventListener('touchend', handleTouchEnd)
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', handleTouchEnd)
    }
  }, [isDragging, handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd])


  return (
    <div className="w-full zoom-lock bg-background">
      {/* Penguin Scroll Progress */}
      <div className="fixed bottom-6 right-6 z-50 hidden md:block">
        <div
          ref={scrollTrackRef}
          className="relative w-32 h-4 bg-white/10 rounded-full overflow-visible cursor-pointer select-none"
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
        >
          {/* Track fill */}
          <div
            className="absolute top-1/2 -translate-y-1/2 left-0 h-1 bg-white/20 rounded-full transition-all duration-75"
            style={{ width: `${scrollProgress}%` }}
          />
          {/* Penguin */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 transition-all ${isDragging ? 'duration-0 scale-110' : 'duration-150 ease-out'}`}
            style={{ left: `calc(${scrollProgress}% - 10px)`, cursor: isDragging ? 'grabbing' : 'grab' }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 64 64"
              className="drop-shadow-lg"
              style={{ transform: `scaleX(${scrollProgress > 50 ? 1 : -1})` }}
            >
              <ellipse cx="32" cy="38" rx="18" ry="22" fill="#1a1a1a"/>
              <ellipse cx="32" cy="38" rx="12" ry="18" fill="#f5f5f5"/>
              <circle cx="32" cy="20" r="14" fill="#1a1a1a"/>
              <circle cx="27" cy="17" r="3" fill="white"/>
              <circle cx="37" cy="17" r="3" fill="white"/>
              <circle cx="27" cy="17" r="1.5" fill="#1a1a1a"/>
              <circle cx="37" cy="17" r="1.5" fill="#1a1a1a"/>
              <ellipse cx="32" cy="24" rx="3" ry="2" fill="#ff9500"/>
              <ellipse cx="14" cy="38" rx="6" ry="3" fill="#1a1a1a" transform="rotate(-20 14 38)"/>
              <ellipse cx="50" cy="38" rx="6" ry="3" fill="#1a1a1a" transform="rotate(20 50 38)"/>
              <ellipse cx="26" cy="58" rx="4" ry="2" fill="#ff9500"/>
              <ellipse cx="38" cy="58" rx="4" ry="2" fill="#ff9500"/>
            </svg>
          </div>
        </div>
      </div>

      {/* Scrolled Nav - pill style */}
      <div
        className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 transition-all duration-500 ${isScrolled ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        <div className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-full px-4 md:px-8 py-2.5 md:py-4 flex items-center gap-3 sm:gap-4 md:gap-8">
          <span className="text-white font-bold text-sm md:text-lg font-[family-name:var(--font-bebas)] tracking-wider">SURF</span>
          <div className="h-4 md:h-5 w-px bg-white/20" />
          <Link href="/home" className="text-white/50 hover:text-white/80 hover:scale-125 transition-all duration-200 text-[10px] sm:text-xs md:text-sm font-[family-name:var(--font-space-grotesk)]">Home</Link>
          <Link href="/pricing" className="text-white/50 hover:text-white/80 hover:scale-125 transition-all duration-200 text-[10px] sm:text-xs md:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Pricing</Link>
          <Link href="/contact" className="text-white/50 hover:text-white/80 hover:scale-125 transition-all duration-200 text-[10px] sm:text-xs md:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block">Contact</Link>
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-full bg-white/10 text-white/70 hover:text-white hover:bg-white/20 transition-all duration-200"
            aria-label="Toggle theme"
          >
            {mounted && (theme === "dark" ? <Sun className="w-3.5 h-3.5 md:w-4 md:h-4" /> : <Moon className="w-3.5 h-3.5 md:w-4 md:h-4" />)}
          </button>
          <Link href="/app" className="bg-white/10 backdrop-blur-md text-white rounded-full px-3 sm:px-4 md:px-5 py-1.5 sm:py-2 text-[10px] sm:text-xs md:text-sm font-medium hover:bg-white/20 hover:scale-115 transition-all duration-200 font-[family-name:var(--font-space-grotesk)] border border-white/20">
            Dashboard
          </Link>
        </div>
      </div>

      {/* Initial Nav - Horizontal Top Navbar */}
      <div
        className={`fixed top-0 left-0 right-0 z-50 px-4 md:px-8 py-4 md:py-6 transition-all duration-300 ${isScrolled ? "opacity-0 pointer-events-none" : "opacity-100"}`}
      >
        <div className="flex justify-between items-center">
          <span className="text-white font-bold text-xl md:text-2xl font-[family-name:var(--font-bebas)] tracking-wider">SURF</span>

          {/* Nav links - both mobile and desktop */}
          <div className="flex items-center gap-3 sm:gap-4 md:gap-6">
            <Link href="/home" className="text-white/50 hover:text-white/80 hover:scale-125 transition-all duration-200 text-[11px] sm:text-xs md:text-sm font-[family-name:var(--font-space-grotesk)]">Home</Link>
            <Link href="/pricing" className="text-white/50 hover:text-white/80 hover:scale-125 transition-all duration-200 text-[11px] sm:text-xs md:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Pricing</Link>
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-white/10 backdrop-blur-md text-white/70 hover:text-white hover:bg-white/20 transition-all duration-200 border border-white/20"
              aria-label="Toggle theme"
            >
              {mounted && (theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />)}
            </button>
            <Link href="/app" className="bg-white/10 backdrop-blur-md text-white rounded-full px-3 sm:px-4 md:px-5 py-1.5 sm:py-2 text-[11px] sm:text-xs md:text-sm font-medium hover:bg-white/20 hover:scale-115 transition-all duration-200 font-[family-name:var(--font-space-grotesk)] border border-white/20">
              Dashboard
            </Link>
          </div>
        </div>
      </div>

      {/* Hero section */}
      <div className="relative md:block">
        {/* Desktop hero images - light and dark versions */}
        <Image
          src="/images/hero.avif"
          alt=""
          width={1920}
          height={1080}
          priority
          unoptimized
          className={`hidden md:block w-full h-auto select-none pointer-events-none transition-opacity duration-300 ${mounted && theme === "dark" ? "opacity-0 absolute inset-0" : "opacity-100"}`}
          draggable={false}
        />
        <Image
          src="/images/dhero.avif"
          alt=""
          width={1920}
          height={1080}
          priority
          unoptimized
          className={`hidden md:block w-full h-auto select-none pointer-events-none transition-opacity duration-300 ${mounted && theme === "dark" ? "opacity-100" : "opacity-0 absolute inset-0"}`}
          draggable={false}
        />

        {/* Hero content - desktop - above center */}
        <div className="absolute inset-0 hidden md:flex flex-col items-center justify-center px-6 pb-48">
          <div className="text-center max-w-2xl">
            <h1 className="text-5xl lg:text-7xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-6 drop-shadow-[0_4px_30px_rgba(0,0,0,0.9)]">
              SURF
            </h1>
            <p className="text-xl lg:text-3xl font-bold text-white font-[family-name:var(--font-space-grotesk)] mb-4 drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
              Meetings that remember themselves
            </p>
            <p className="text-base lg:text-xl font-medium text-white/80 font-[family-name:var(--font-space-grotesk)] leading-relaxed drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)] mb-8">
              AI summaries. Search across all meetings. Live translation in 100+ languages. 4K video. AI that holds context for everything.
            </p>
            <LiquidButton size="xl" className="text-white font-[family-name:var(--font-space-grotesk)]">
              <Link href="/app">
                Get Started for Free
              </Link>
            </LiquidButton>
          </div>
        </div>

        {/* Mobile hero section */}
        <div className="md:hidden relative">
          <Image
            src="/images/mhero.avif"
            alt=""
            width={750}
            height={1334}
            priority
            unoptimized
            className="w-full h-auto select-none pointer-events-none"
            draggable={false}
          />

          {/* Mobile hero content - centered over image */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
            <div className="text-center max-w-sm">
              <h1 className="text-4xl sm:text-5xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-3 drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
                SURF
              </h1>
              <p className="text-base sm:text-lg font-bold text-white font-[family-name:var(--font-space-grotesk)] mb-2 drop-shadow-[0_2px_15px_rgba(0,0,0,0.9)]">
                Meetings that remember themselves
              </p>
              <p className="text-xs sm:text-sm font-medium text-white/80 font-[family-name:var(--font-space-grotesk)] leading-relaxed drop-shadow-[0_2px_15px_rgba(0,0,0,0.9)] mb-5">
                AI summaries. Search across all meetings. Live translation in 100+ languages.
              </p>
              <LiquidButton size="lg" className="text-white font-[family-name:var(--font-space-grotesk)]">
                <Link href="/app">
                  Get Started for Free
                </Link>
              </LiquidButton>
            </div>
          </div>
        </div>
      </div>

      {/* Features section */}
      <div id="features" className="relative bg-black">
        {/* Desktop features image */}
        <Image
          src="/images/feat.avif"
          alt=""
          width={1920}
          height={1080}
          unoptimized
          className="hidden md:block dark:hidden w-full h-auto select-none pointer-events-none"
          draggable={false}
        />
        <Image
          src="/images/dfeat.avif"
          alt=""
          width={1920}
          height={1080}
          unoptimized
          className="hidden md:dark:block w-full h-auto select-none pointer-events-none"
          draggable={false}
        />

        {/* Mobile features section */}
        <div className="md:hidden relative">
          <Image
            src="/images/mfeat.avif"
            alt=""
            width={750}
            height={1334}
            unoptimized
            className="w-full h-auto select-none pointer-events-none dark:hidden"
            draggable={false}
          />
          <Image
            src="/images/mdfeat.avif"
            alt=""
            width={750}
            height={1334}
            unoptimized
            className="w-full h-auto select-none pointer-events-none hidden dark:block"
            draggable={false}
          />

          {/* Why Surf stats - mobile */}
          <div className="absolute bottom-[8%] left-4 right-4">
            <div className="bg-white/5 backdrop-blur-xl rounded-xl border border-white/10 p-4">
              <p className="text-white/40 text-[10px] font-bold uppercase tracking-[0.15em] mb-3 text-center font-[family-name:var(--font-space-grotesk)]">Why Surf</p>
              <div className="flex justify-around">
                <div className="text-center">
                  <p className="text-white/90 text-lg font-[family-name:var(--font-bebas)] mb-0.5">50ms</p>
                  <p className="text-white/40 text-[9px] font-[family-name:var(--font-space-grotesk)]">Latency</p>
                </div>
                <div className="text-center">
                  <p className="text-white/90 text-lg font-[family-name:var(--font-bebas)] mb-0.5">100+</p>
                  <p className="text-white/40 text-[9px] font-[family-name:var(--font-space-grotesk)]">Languages</p>
                </div>
                <div className="text-center">
                  <p className="text-white/90 text-lg font-[family-name:var(--font-bebas)] mb-0.5">99.5%</p>
                  <p className="text-white/40 text-[9px] font-[family-name:var(--font-space-grotesk)]">Accuracy</p>
                </div>
              </div>
            </div>
          </div>

          {/* Feature text overlays - mobile */}
          <div className="absolute top-[15%] left-0 right-0 px-4 space-y-2">
            <p className="text-center text-sm font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              4K video with noise cancellation
            </p>
            <p className="text-center text-sm font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              99.5% accurate transcription
            </p>
          </div>

          <div className="absolute top-[45%] left-0 right-0 px-4 space-y-2">
            <p className="text-center text-sm font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Search by context, not keywords
            </p>
            <p className="text-center text-sm font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              AI memory for every conversation
            </p>
          </div>
        </div>

        {/* Why Surf - desktop only */}
        <div className="absolute bottom-[18%] left-[5%] hidden lg:block">
          <div className="bg-black/60 backdrop-blur-2xl rounded-2xl border border-white/20 p-6 shadow-2xl shadow-black/40">
            <div className="flex items-center gap-2 mb-5">
              <div className="w-2 h-2 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" />
              <p className="text-white/60 text-sm font-bold uppercase tracking-[0.2em] font-[family-name:var(--font-space-grotesk)]">Why Surf</p>
            </div>
            <div className="flex gap-8">
              <div className="text-center group">
                <div className="relative">
                  <p className="text-white text-4xl font-[family-name:var(--font-bebas)] tracking-wide">50<span className="text-lg text-white/60">ms</span></p>
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-gradient-to-r from-violet-500 to-cyan-500 rounded-full opacity-60" />
                </div>
                <p className="text-white/40 text-xs font-medium font-[family-name:var(--font-space-grotesk)] mt-2">Latency</p>
              </div>
              <div className="w-px h-16 bg-gradient-to-b from-transparent via-white/20 to-transparent" />
              <div className="text-center group">
                <div className="relative">
                  <p className="text-white text-4xl font-[family-name:var(--font-bebas)] tracking-wide">100<span className="text-lg text-white/60">+</span></p>
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-gradient-to-r from-cyan-500 to-emerald-500 rounded-full opacity-60" />
                </div>
                <p className="text-white/40 text-xs font-medium font-[family-name:var(--font-space-grotesk)] mt-2">Languages</p>
              </div>
              <div className="w-px h-16 bg-gradient-to-b from-transparent via-white/20 to-transparent" />
              <div className="text-center group">
                <div className="relative">
                  <p className="text-white text-4xl font-[family-name:var(--font-bebas)] tracking-wide">99.5<span className="text-lg text-white/60">%</span></p>
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-gradient-to-r from-emerald-500 to-violet-500 rounded-full opacity-60" />
                </div>
                <p className="text-white/40 text-xs font-medium font-[family-name:var(--font-space-grotesk)] mt-2">Accuracy</p>
              </div>
            </div>
          </div>
        </div>

        {/* Live Translation Preview - desktop only */}
        <div className="absolute top-[calc(8%-10px)] right-[5%] hidden lg:block">
          <div
            className="relative transition-all duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
            style={{
              width: phase === "typing" && displayedOriginal.length < 10 ? '260px' :
                     phase === "typing" ? '340px' : '400px',
              transform: `scale(${phase === "done" ? 1 : 0.98})`
            }}
          >
            {/* Glow effect behind card */}
            <div
              className="absolute -inset-4 rounded-3xl transition-all duration-700"
              style={{
                background: phase === "typing"
                  ? `radial-gradient(ellipse at center, ${currentTranslationData.color.includes('violet') ? 'rgba(139,92,246,0.15)' : currentTranslationData.color.includes('blue') ? 'rgba(59,130,246,0.15)' : 'rgba(236,72,153,0.15)'} 0%, transparent 70%)`
                  : phase === "translating"
                  ? 'radial-gradient(ellipse at center, rgba(34,211,238,0.1) 0%, transparent 70%)'
                  : 'radial-gradient(ellipse at center, rgba(52,211,153,0.1) 0%, transparent 70%)',
                opacity: displayedOriginal.length > 5 ? 1 : 0
              }}
            />

            {/* Main card */}
            <div className="relative bg-black/60 backdrop-blur-2xl rounded-2xl border border-white/20 overflow-hidden shadow-2xl shadow-black/40">
              {/* Animated border glow */}
              <div
                className="absolute inset-0 rounded-2xl transition-opacity duration-500"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
                  opacity: phase === "typing" ? 0.5 : 0
                }}
              />

              {/* Header */}
              <div className="relative flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <div className="relative flex items-center justify-center">
                    <div
                      className="absolute w-6 h-6 rounded-full transition-all duration-300"
                      style={{
                        background: phase === "typing" ? 'rgba(239,68,68,0.2)' : 'transparent',
                        transform: phase === "typing" ? 'scale(1.5)' : 'scale(1)',
                        opacity: phase === "typing" ? 1 : 0
                      }}
                    />
                    <div className="relative w-2.5 h-2.5 rounded-full bg-gradient-to-r from-red-500 to-rose-400 shadow-lg shadow-red-500/50" />
                  </div>
                  <span className="text-[13px] text-white/90 font-semibold tracking-wide font-[family-name:var(--font-space-grotesk)]">Live Translation</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all duration-300"
                    style={{
                      background: phase === "typing" ? 'rgba(255,255,255,0.05)' :
                                  phase === "translating" ? 'rgba(34,211,238,0.1)' : 'rgba(52,211,153,0.1)',
                      borderColor: phase === "typing" ? 'rgba(255,255,255,0.1)' :
                                   phase === "translating" ? 'rgba(34,211,238,0.2)' : 'rgba(52,211,153,0.2)'
                    }}
                  >
                    <div
                      className="w-1.5 h-1.5 rounded-full transition-all duration-300"
                      style={{
                        background: phase === "typing" ? '#fff' :
                                    phase === "translating" ? '#22d3ee' : '#34d399',
                        boxShadow: phase === "typing" ? '0 0 6px rgba(255,255,255,0.5)' :
                                   phase === "translating" ? '0 0 6px rgba(34,211,238,0.5)' : '0 0 6px rgba(52,211,153,0.5)'
                      }}
                    />
                    <span
                      className="text-[10px] font-semibold font-[family-name:var(--font-space-grotesk)] uppercase tracking-wider transition-colors duration-300"
                      style={{
                        color: phase === "typing" ? 'rgba(255,255,255,0.6)' :
                               phase === "translating" ? '#22d3ee' : '#34d399'
                      }}
                    >
                      {phase === "typing" ? 'Listening' : phase === "translating" ? 'Processing' : 'Complete'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20 border border-white/5">
                    <span className={`text-[10px] font-mono font-medium tabular-nums transition-colors ${latency < 45 ? 'text-emerald-400' : latency < 55 ? 'text-yellow-400' : 'text-orange-400'}`}>{latency}ms</span>
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="relative p-4">
                {/* Speaker */}
                <div className="flex items-start gap-3">
                  {/* Avatar with dynamic effects */}
                  <div className="relative">
                    <div
                      className={`relative rounded-xl bg-gradient-to-br ${currentTranslationData.color} flex items-center justify-center flex-shrink-0 font-bold text-white shadow-xl transition-all duration-500 ease-out`}
                      style={{
                        width: displayedOriginal.length > 15 ? '44px' : '36px',
                        height: displayedOriginal.length > 15 ? '44px' : '36px',
                        fontSize: displayedOriginal.length > 15 ? '13px' : '11px'
                      }}
                    >
                      {currentTranslationData.initials}
                    </div>
                    {/* Speaking indicator badge */}
                    <div
                      className="absolute -bottom-1 -right-1 rounded-full bg-emerald-500 flex items-center justify-center transition-all duration-300 shadow-lg shadow-emerald-500/50"
                      style={{
                        width: phase === "typing" ? '18px' : '0px',
                        height: phase === "typing" ? '18px' : '0px',
                        opacity: phase === "typing" ? 1 : 0
                      }}
                    >
                      <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
                        <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                      </svg>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 mb-1.5">
                      <span
                        className="text-white font-bold font-[family-name:var(--font-space-grotesk)] transition-all duration-500"
                        style={{ fontSize: displayedOriginal.length > 15 ? '15px' : '13px' }}
                      >
                        {currentTranslationData.speaker}
                      </span>
                      {/* Audio waveform visualizer */}
                      {phase === "typing" && (
                        <div className="flex items-center gap-[3px] h-4 px-2 py-1 rounded-full bg-white/5">
                          {audioLevels.map((level, i) => (
                            <div
                              key={i}
                              className="w-[3px] rounded-full transition-all duration-75"
                              style={{
                                height: `${Math.max(20, level * 100)}%`,
                                background: `linear-gradient(to top, #8b5cf6, #06b6d4)`
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <div
                      className="relative transition-all duration-500"
                      style={{ minHeight: displayedOriginal.length > 15 ? '52px' : '28px' }}
                    >
                      <p
                        className="text-white font-[family-name:var(--font-space-grotesk)] leading-relaxed transition-all duration-300"
                        style={{
                          fontSize: displayedOriginal.length > 25 ? '16px' : displayedOriginal.length > 10 ? '14px' : '13px'
                        }}
                      >
                        <span className="text-white/40">"</span>
                        {displayedOriginal}
                        {phase === "typing" && (
                          <span
                            className="inline-block w-[2px] ml-0.5 bg-white rounded-full animate-pulse"
                            style={{ height: displayedOriginal.length > 25 ? '18px' : '14px' }}
                          />
                        )}
                        <span className="text-white/40">"</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Translations section */}
                <div
                  className="overflow-hidden transition-all duration-700 ease-out"
                  style={{
                    maxHeight: phase !== "typing" || displayedOriginal.length >= currentTranslationData.original.length ? '250px' : '0px',
                    opacity: phase !== "typing" || displayedOriginal.length >= currentTranslationData.original.length ? 1 : 0,
                    marginTop: phase !== "typing" || displayedOriginal.length >= currentTranslationData.original.length ? '14px' : '0px'
                  }}
                >
                  {/* Animated divider */}
                  <div className="relative h-px mb-3 overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent" />
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent transition-transform duration-1000"
                      style={{
                        transform: phase === "translating" ? 'translateX(0%)' : 'translateX(-100%)'
                      }}
                    />
                  </div>

                  {/* Translations */}
                  <div className="space-y-2">
                    {currentTranslationData.langs.map((lang, i) => {
                      const isComplete = displayedTranslations[i]?.length === lang.text.length
                      const isTyping = phase === "translating" && (displayedTranslations[i]?.length ?? 0) < lang.text.length
                      const hasContent = (displayedTranslations[i]?.length ?? 0) > 0

                      return (
                        <div
                          key={lang.code}
                          className="transition-all duration-500 ease-out"
                          style={{
                            opacity: hasContent ? 1 : 0.3,
                            transform: hasContent ? 'translateX(0) scale(1)' : 'translateX(-8px) scale(0.98)',
                            maxHeight: hasContent ? '50px' : '20px'
                          }}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span
                                className="w-8 text-[9px] font-bold font-[family-name:var(--font-space-grotesk)] tracking-wider rounded px-1.5 py-1 text-center transition-all duration-300"
                                style={{
                                  background: isComplete ? 'rgba(52,211,153,0.15)' : isTyping ? 'rgba(34,211,238,0.15)' : 'rgba(255,255,255,0.05)',
                                  color: isComplete ? '#34d399' : isTyping ? '#22d3ee' : 'rgba(255,255,255,0.4)'
                                }}
                              >
                                {lang.code}
                              </span>
                              {isComplete && (
                                <div className="flex items-center gap-0.5 animate-in fade-in duration-300">
                                  <svg className="w-2.5 h-2.5 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                  <span className="text-[8px] text-emerald-400/80 font-[family-name:var(--font-space-grotesk)]">{lang.confidence}%</span>
                                </div>
                              )}
                              {isTyping && (
                                <div className="flex gap-0.5">
                                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0ms', animationDuration: '0.6s' }} />
                                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s', animationDuration: '0.6s' }} />
                                  <div className="w-1 h-1 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s', animationDuration: '0.6s' }} />
                                </div>
                              )}
                            </div>
                            <p className="text-white/70 text-[13px] font-[family-name:var(--font-space-grotesk)] leading-relaxed flex-1">
                              {displayedTranslations[i]}
                              {isTyping && (
                                <span className="inline-block w-[2px] h-3 bg-cyan-400 ml-0.5 rounded-full animate-pulse" />
                              )}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Bottom bar - slides in when done */}
                <div
                  className="flex items-center justify-between transition-all duration-500 ease-out overflow-hidden"
                  style={{
                    maxHeight: phase === "done" ? '36px' : '0px',
                    opacity: phase === "done" ? 1 : 0,
                    marginTop: phase === "done" ? '12px' : '0px',
                    paddingTop: phase === "done" ? '12px' : '0px',
                    borderTop: phase === "done" ? '1px solid rgba(255,255,255,0.05)' : 'none'
                  }}
                >
                  <div className="flex items-center gap-3 text-white/30">
                    <div className="flex items-center gap-1.5">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
                      </svg>
                      <span className="text-[10px] font-[family-name:var(--font-space-grotesk)]">3 langs</span>
                    </div>
                    <div className="w-1 h-1 rounded-full bg-white/20" />
                    <div className="flex items-center gap-1.5">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      <span className="text-[10px] font-[family-name:var(--font-space-grotesk)]">Real-time</span>
                    </div>
                  </div>
                  <span className="text-[9px] text-white/20 font-[family-name:var(--font-space-grotesk)]">Surf AI</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Custom keyframes */}
        <style jsx>{`
          @keyframes shimmer {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
        `}</style>

        {/* Works with your stack - desktop only */}
        <div className="absolute bottom-[6%] right-[5%] hidden lg:block">
          <div className="bg-black/60 backdrop-blur-2xl rounded-2xl border border-white/20 p-6 shadow-2xl shadow-black/40">
            <div className="flex items-center gap-2 mb-5">
              <div className="w-2 h-2 rounded-full bg-gradient-to-r from-blue-400 to-violet-400" />
              <p className="text-white/60 text-sm font-bold uppercase tracking-[0.2em] font-[family-name:var(--font-space-grotesk)]">Integrations</p>
            </div>
            <div className="flex gap-4">
              <div className="group flex flex-col items-center gap-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 group-hover:bg-white/10 group-hover:scale-110 transition-all duration-200">
                  <svg className="w-7 h-7" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                </div>
                <span className="text-white/40 text-[10px] font-[family-name:var(--font-space-grotesk)]">Google</span>
              </div>
              <div className="group flex flex-col items-center gap-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 group-hover:bg-white/10 group-hover:scale-110 transition-all duration-200">
                  <svg className="w-7 h-7" viewBox="0 0 24 24">
                    <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z"/>
                    <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z"/>
                    <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z"/>
                    <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
                  </svg>
                </div>
                <span className="text-white/40 text-[10px] font-[family-name:var(--font-space-grotesk)]">Slack</span>
              </div>
              <div className="group flex flex-col items-center gap-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 group-hover:bg-white/10 group-hover:scale-110 transition-all duration-200">
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="#5865F2">
                    <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"/>
                  </svg>
                </div>
                <span className="text-white/40 text-[10px] font-[family-name:var(--font-space-grotesk)]">Discord</span>
              </div>
              <div className="group flex flex-col items-center gap-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 group-hover:bg-white/10 group-hover:scale-110 transition-all duration-200">
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="white">
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                  </svg>
                </div>
                <span className="text-white/40 text-[10px] font-[family-name:var(--font-space-grotesk)]">GitHub</span>
              </div>
              <div className="group flex flex-col items-center gap-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10 group-hover:bg-white/10 group-hover:scale-110 transition-all duration-200">
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="white">
                    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952l1.448.327s0 .84-1.168.84l-3.22.186c-.094-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.14c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"/>
                  </svg>
                </div>
                <span className="text-white/40 text-[10px] font-[family-name:var(--font-space-grotesk)]">Notion</span>
              </div>
            </div>
          </div>
        </div>

        {/* Floating product info one-liners - desktop only */}
        <p className="absolute top-[calc(30%-290px)] left-1/2 -translate-x-1/2 hidden lg:block text-2xl font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
          Crystal clear 4K. Zero background noise.
        </p>
        <p className="absolute top-[calc(30%-250px)] left-1/2 -translate-x-1/2 hidden lg:block text-2xl font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
          Every word captured. 100+ languages.
        </p>
        <p className="absolute top-[calc(50%+3px)] left-1/2 -translate-x-1/2 hidden lg:block text-2xl font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
          Find anything. Search by meaning.
        </p>
        <p className="absolute top-[calc(50%+43px)] left-1/2 -translate-x-1/2 hidden lg:block text-2xl font-semibold text-white font-[family-name:var(--font-space-grotesk)] drop-shadow-[0_2px_20px_rgba(0,0,0,0.9)]">
          AI that remembers everything.
        </p>

      </div>

      {/* End section - Desktop */}
      <div className="hidden md:block relative overflow-hidden">
        <Image
          src="/images/end.avif"
          alt=""
          width={1920}
          height={1080}
          unoptimized
          className="w-full h-auto select-none pointer-events-none dark:hidden"
          draggable={false}
        />
        <Image
          src="/images/dend.avif"
          alt=""
          width={1920}
          height={1080}
          unoptimized
          className="w-full h-auto select-none pointer-events-none hidden dark:block"
          draggable={false}
        />

        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ marginTop: '-750px' }}>
          {/* Liquid Glass card */}
          <div className="relative p-10">
            {/* Liquid glass background */}
            <div className="absolute top-0 left-0 h-full w-full rounded-3xl bg-white/5 backdrop-blur-md" />
            <div
              className="absolute top-0 left-0 isolate -z-10 h-full w-full overflow-hidden rounded-3xl"
              style={{ backdropFilter: 'url("#liquid-glass-filter")' }}
            />

            <div className="relative z-10">
              <h2 className="text-5xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider text-center mb-10">
                EVERYTHING YOUR MEETINGS NEED
              </h2>
              <div className="grid md:grid-cols-2 gap-x-12 gap-y-6 max-w-xl">
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">HD video calls</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">Real-time transcription</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">Live translation</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">AI meeting summaries</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">Cloud recording</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">AI chat assistant</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">Focus mode tracking</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 font-[family-name:var(--font-space-grotesk)]">E2E encryption</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Liquid Glass SVG Filter */}
        <svg className="hidden">
          <defs>
            <filter
              id="liquid-glass-filter"
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.05 0.05"
                numOctaves="1"
                seed="1"
                result="turbulence"
              />
              <feGaussianBlur in="turbulence" stdDeviation="2" result="blurredNoise" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="blurredNoise"
                scale="70"
                xChannelSelector="R"
                yChannelSelector="B"
                result="displaced"
              />
              <feGaussianBlur in="displaced" stdDeviation="4" result="finalBlur" />
              <feComposite in="finalBlur" in2="finalBlur" operator="over" />
            </filter>
          </defs>
        </svg>

        {/* Footer - Desktop */}
        <div className="absolute bottom-0 left-0 right-0">
          <footer className="w-full bg-black/5 dark:bg-black/10 backdrop-blur-[2px]">
            <div className="mx-auto w-full max-w-6xl px-8 py-10">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
                {/* Left: Brand + socials */}
                <div className="flex items-center gap-6">
                  <Link href="/home" className="flex items-center gap-2">
                    <Image src="/logo.avif" alt="Logo" width={28} height={28} />
                    <span className="text-xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider">SURF</span>
                  </Link>
                  <div className="h-4 w-px bg-white/20" />
                  <div className="flex items-center gap-0">
                    <Link
                      href="https://github.com/surfmeet/call"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="GitHub"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.github className="size-4 text-white/60 hover:text-white transition-colors" />
                    </Link>
                    <Link
                      href="https://discord.gg/meets"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Discord"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.discord className="size-4 text-white/60 hover:text-white transition-colors" />
                    </Link>
                    <Link
                      href="https://x.com/surfmeet"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="X"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.x className="size-4 text-white/60 hover:text-white transition-colors" />
                    </Link>
                  </div>
                </div>

                {/* Right: Links */}
                <div className="flex flex-wrap items-center gap-6 text-sm">
                  <Link href="/pricing" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Pricing
                  </Link>
                  <Link href="/privacy" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Privacy
                  </Link>
                  <Link href="/terms" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Terms
                  </Link>
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between pt-6 border-t border-white/10">
                <p className="text-white/50 text-xs font-[family-name:var(--font-space-grotesk)]">
                  &copy; {new Date().getFullYear()} Surf. All rights reserved.
                </p>
                <div className="flex items-center gap-2 text-white/50 text-xs font-[family-name:var(--font-space-grotesk)]">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                  All systems operational
                </div>
              </div>
            </div>
          </footer>
        </div>

      </div>

      {/* End section - Mobile */}
      <div className="md:hidden relative overflow-hidden">
        <Image
          src="/images/mend.avif"
          alt=""
          width={750}
          height={1334}
          unoptimized
          className="w-full h-auto select-none pointer-events-none dark:hidden"
          draggable={false}
        />
        <Image
          src="/images/mdend.avif"
          alt=""
          width={750}
          height={1334}
          unoptimized
          className="w-full h-auto select-none pointer-events-none hidden dark:block"
          draggable={false}
        />

        <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
          {/* Liquid Glass card - Mobile */}
          <div className="relative p-6">
            {/* Liquid glass background */}
            <div className="absolute top-0 left-0 h-full w-full rounded-2xl bg-white/5 backdrop-blur-md" />
            <div
              className="absolute top-0 left-0 isolate -z-10 h-full w-full overflow-hidden rounded-2xl"
              style={{ backdropFilter: 'url("#liquid-glass-filter-mobile")' }}
            />

            <div className="relative z-10">
              <h2 className="text-2xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider text-center mb-6">
                EVERYTHING YOUR MEETINGS NEED
              </h2>
              <div className="grid grid-cols-1 gap-y-3 max-w-xs">
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">HD video calls</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">Real-time transcription</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">Live translation</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">AI meeting summaries</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">Cloud recording</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">AI chat assistant</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">Focus mode tracking</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-white/30">—</span>
                  <p className="text-white/70 text-sm font-[family-name:var(--font-space-grotesk)]">E2E encryption</p>
                </div>
              </div>
            </div>
          </div>

          {/* Liquid Glass SVG Filter - Mobile */}
          <svg className="hidden">
            <defs>
              <filter
                id="liquid-glass-filter-mobile"
                x="0%"
                y="0%"
                width="100%"
                height="100%"
                colorInterpolationFilters="sRGB"
              >
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.05 0.05"
                  numOctaves="1"
                  seed="1"
                  result="turbulence"
                />
                <feGaussianBlur in="turbulence" stdDeviation="2" result="blurredNoise" />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="blurredNoise"
                  scale="70"
                  xChannelSelector="R"
                  yChannelSelector="B"
                  result="displaced"
                />
                <feGaussianBlur in="displaced" stdDeviation="4" result="finalBlur" />
                <feComposite in="finalBlur" in2="finalBlur" operator="over" />
              </filter>
            </defs>
          </svg>
        </div>

        {/* Footer - Mobile */}
        <div className="absolute bottom-0 left-0 right-0">
          <footer className="w-full bg-black/5 dark:bg-black/10 backdrop-blur-[2px]">
            <div className="px-5 py-6">
              <div className="flex flex-col gap-5">
                {/* Brand + socials */}
                <div className="flex items-center justify-between">
                  <Link href="/home" className="flex items-center gap-2">
                    <Image src="/logo.avif" alt="Logo" width={22} height={22} />
                    <span className="text-lg font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider">SURF</span>
                  </Link>
                  <div className="flex items-center gap-0">
                    <Link
                      href="https://github.com/surfmeet/call"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="GitHub"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.github className="size-4 text-white/60" />
                    </Link>
                    <Link
                      href="https://discord.gg/meets"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Discord"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.discord className="size-4 text-white/60" />
                    </Link>
                    <Link
                      href="https://x.com/surfmeet"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="X"
                      className="p-2 rounded-md hover:bg-white/10 transition-colors"
                    >
                      <Icons.x className="size-4 text-white/60" />
                    </Link>
                  </div>
                </div>

                {/* Links */}
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
                  <Link href="/pricing" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Pricing
                  </Link>
                  <Link href="/privacy" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Privacy
                  </Link>
                  <Link href="/terms" className="text-white/70 hover:text-white transition-colors font-[family-name:var(--font-space-grotesk)]">
                    Terms
                  </Link>
                </div>

                {/* Bottom bar */}
                <div className="flex items-center justify-between pt-4 border-t border-white/10">
                  <p className="text-white/50 text-[10px] font-[family-name:var(--font-space-grotesk)]">
                    &copy; {new Date().getFullYear()} Surf
                  </p>
                  <div className="flex items-center gap-1.5 text-white/50 text-[10px] font-[family-name:var(--font-space-grotesk)]">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                    Operational
                  </div>
                </div>
              </div>
            </div>
          </footer>
        </div>

      </div>

    </div>
  )
}
