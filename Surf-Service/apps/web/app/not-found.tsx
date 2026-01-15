import Link from "next/link"

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
      <div className="text-center max-w-md mx-auto">
        {/* 404 Number */}
        <h1 className="text-[120px] sm:text-[180px] font-bold text-foreground font-[family-name:var(--font-bebas)] leading-none tracking-wider opacity-10">
          404
        </h1>

        {/* Message */}
        <div className="-mt-8 sm:-mt-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3">
            PAGE NOT FOUND
          </h2>
          <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-8">
            The page you're looking for doesn't exist or has been moved.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/home"
            className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Go Home
          </Link>
          <Link
            href="/app"
            className="inline-flex items-center justify-center gap-2 bg-muted text-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-muted/80 transition-all font-[family-name:var(--font-space-grotesk)] border border-border"
          >
            Dashboard
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </Link>
        </div>

        {/* Help */}
        <p className="mt-8 text-xs text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
          Need help?{" "}
          <Link href="/contact" className="text-primary hover:underline">
            Contact us
          </Link>
        </p>
      </div>
    </div>
  )
}
