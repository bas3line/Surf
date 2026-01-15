"use client"

import { useState, useEffect, useCallback, useRef } from 'react'
import { cn } from '@surf/ui/lib/utils'
import { Spinner } from './spinner'

// All images across the entire site - preload everything for smooth navigation
const ALL_SITE_IMAGES = [
  // Home page
  '/images/hero.avif',
  '/images/mhero.avif',
  '/images/dhero.avif',
  '/images/mdhero.avif',
  '/images/feat.avif',
  '/images/mfeat.avif',
  '/images/dfeat.avif',
  '/images/mdfeat.avif',
  '/images/end.avif',
  '/images/mend.avif',
  '/images/dend.avif',
  '/images/mdend.avif',
  // Pricing page
  '/images/pricing.avif',
  '/images/mpricing.avif',
  '/images/dpricing.avif',
  '/images/mdpricing.avif',
  // Logos and common assets
  '/logo.avif',
  '/og.avif',
  '/images/ulogo.avif',
]

interface LoadingScreenProps {
  onLoadComplete?: () => void
}

type LoadingPhase = 'loading' | 'complete' | 'done'

const STORAGE_KEY = 'surf-assets-loaded'
const MIN_SPINNER_DURATION = 1000 // Minimum 1 full spin cycle

export function LoadingScreen({ onLoadComplete }: LoadingScreenProps) {
  const [phase, setPhase] = useState<LoadingPhase>('loading')
  const [canComplete, setCanComplete] = useState(false)
  const imagesLoadedRef = useRef(false)

  const preloadImages = useCallback(() => {
    let loadedCount = 0
    const totalImages = ALL_SITE_IMAGES.length

    ALL_SITE_IMAGES.forEach((src) => {
      const img = new Image()
      img.src = src
      img.onload = () => {
        loadedCount++
        if (loadedCount === totalImages) {
          imagesLoadedRef.current = true
        }
      }
      img.onerror = () => {
        loadedCount++
        if (loadedCount === totalImages) {
          imagesLoadedRef.current = true
        }
      }
    })
  }, [])

  useEffect(() => {
    // Start preloading images
    preloadImages()

    // Ensure minimum spinner duration for at least 1 full rotation
    const timer = setTimeout(() => {
      setCanComplete(true)
    }, MIN_SPINNER_DURATION)

    return () => clearTimeout(timer)
  }, [preloadImages])

  // Transition to complete when both conditions are met
  useEffect(() => {
    if (canComplete && phase === 'loading') {
      // Check if images are loaded, if not wait a bit more
      const checkAndComplete = () => {
        if (imagesLoadedRef.current) {
          setPhase('complete')
        } else {
          // Check again in 100ms
          setTimeout(checkAndComplete, 100)
        }
      }
      checkAndComplete()
    }
  }, [canComplete, phase])

  // Handle phase transitions
  useEffect(() => {
    if (phase === 'complete') {
      // Show checkmark for 500ms, then fade out
      const timer = setTimeout(() => {
        setPhase('done')
        // Mark as loaded in localStorage (persists across sessions)
        try {
          localStorage.setItem(STORAGE_KEY, 'true')
        } catch {}
      }, 500)
      return () => clearTimeout(timer)
    }

    if (phase === 'done') {
      // Fade out animation complete
      const timer = setTimeout(() => {
        onLoadComplete?.()
      }, 300)
      return () => clearTimeout(timer)
    }
  }, [phase, onLoadComplete])

  return (
    <div
      className={cn(
        'fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black transition-opacity duration-400',
        phase === 'done' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      {/* Spinner / Checkmark Container - Vercel Attack Mode style */}
      <div className="relative h-10 w-10 flex items-center justify-center">
        {/* Spinner - fades out when complete */}
        <div
          className={cn(
            'absolute inset-0 flex items-center justify-center transition-all duration-300',
            phase === 'complete' || phase === 'done'
              ? 'opacity-0 scale-75'
              : 'opacity-100 scale-100'
          )}
        >
          <Spinner size={32} color="white" />
        </div>

        {/* Checkmark - fades in when complete */}
        <div
          className={cn(
            'absolute inset-0 flex items-center justify-center transition-all duration-300',
            phase === 'complete' || phase === 'done'
              ? 'opacity-100 scale-100'
              : 'opacity-0 scale-75'
          )}
        >
          <svg
            className="w-8 h-8 text-white"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
      </div>

      {/* Status Text */}
      <p
        className={cn(
          'mt-6 text-sm text-white/60 font-[family-name:var(--font-space-grotesk)] transition-all duration-300',
          phase === 'complete' || phase === 'done' ? 'opacity-0' : 'opacity-100'
        )}
      >
        Verifying your browser...
      </p>
    </div>
  )
}
