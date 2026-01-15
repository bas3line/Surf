import Link from "next/link"

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 md:px-8 py-4 sm:py-6 flex justify-between items-center bg-background/80 backdrop-blur-md border-b border-border">
        <Link href="/home" className="text-foreground font-bold text-xl sm:text-2xl font-[family-name:var(--font-bebas)] tracking-wider">
          SURF
        </Link>
        <div className="flex items-center gap-3 sm:gap-4 md:gap-8">
          <Link href="/home" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Home</Link>
          <Link href="/pricing" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden sm:block">Pricing</Link>
          <Link href="/contact" className="text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)] hidden md:block">Contact</Link>
          <Link href="/app" className="bg-primary text-primary-foreground rounded-full px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]">
            Dashboard
          </Link>
        </div>
      </nav>

      {/* Content */}
      <div className="pt-24 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
            PRIVACY POLICY
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-8 sm:mb-12">
            Last updated: December 2026
          </p>

          <div className="space-y-8 sm:space-y-12 text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)]">
            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                INTRODUCTION
              </h2>
              <p className="mb-4">
                At Surf ("we", "our", or "us"), we take your privacy seriously. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our video conferencing and AI transcription services.
              </p>
              <p>
                Please read this privacy policy carefully. If you do not agree with the terms of this privacy policy, please do not access the service.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                INFORMATION WE COLLECT
              </h2>

              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">Personal Information</h3>
              <p className="mb-4">
                We may collect personal information that you voluntarily provide when registering for an account, including:
              </p>
              <ul className="list-disc list-inside mb-6 space-y-2">
                <li>Name and email address</li>
                <li>Profile information and avatar</li>
                <li>Payment and billing information</li>
                <li>Company or organization details</li>
              </ul>

              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">Meeting Data</h3>
              <p className="mb-4">
                When you use our services, we process:
              </p>
              <ul className="list-disc list-inside mb-6 space-y-2">
                <li>Audio and video streams during meetings</li>
                <li>AI-generated transcriptions and summaries</li>
                <li>Chat messages sent during meetings</li>
                <li>Meeting metadata (duration, participants, etc.)</li>
              </ul>

              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">Automatically Collected Information</h3>
              <p>
                We automatically collect certain information when you access our service, including device information, IP address, browser type, and usage patterns.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                HOW WE USE YOUR INFORMATION
              </h2>
              <p className="mb-4">We use the information we collect to:</p>
              <ul className="list-disc list-inside space-y-2">
                <li>Provide and maintain our video conferencing service</li>
                <li>Generate AI transcriptions and meeting summaries</li>
                <li>Process payments and manage subscriptions</li>
                <li>Send administrative and service-related communications</li>
                <li>Improve our AI models and service quality</li>
                <li>Detect and prevent fraud or security issues</li>
                <li>Comply with legal obligations</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                DATA SECURITY
              </h2>
              <p className="mb-4">
                We implement robust security measures to protect your data:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>End-to-end encryption for all meeting content</li>
                <li>AES-256 encryption for data at rest</li>
                <li>TLS 1.3 for data in transit</li>
                <li>SOC 2 Type II certified infrastructure</li>
                <li>Regular security audits and penetration testing</li>
                <li>Multi-factor authentication support</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                DATA RETENTION
              </h2>
              <p className="mb-4">
                We retain your data for as long as your account is active or as needed to provide services. Specifically:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Meeting recordings and transcriptions: Retained based on your plan (7 days to unlimited)</li>
                <li>Account information: Retained until account deletion</li>
                <li>Billing records: Retained for 7 years for legal compliance</li>
              </ul>
              <p className="mt-4">
                You can request deletion of your data at any time by contacting us or through your account settings.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                YOUR RIGHTS
              </h2>
              <p className="mb-4">Depending on your location, you may have the following rights:</p>
              <ul className="list-disc list-inside space-y-2">
                <li>Access and receive a copy of your personal data</li>
                <li>Rectify inaccurate personal data</li>
                <li>Request deletion of your personal data</li>
                <li>Object to or restrict processing of your data</li>
                <li>Data portability</li>
                <li>Withdraw consent at any time</li>
              </ul>
              <p className="mt-4">
                To exercise these rights, please contact us at privacy@surf.live
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                INTERNATIONAL TRANSFERS
              </h2>
              <p>
                Your information may be transferred to and processed in countries other than your own. We ensure appropriate safeguards are in place, including Standard Contractual Clauses approved by the European Commission, to protect your data during international transfers.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                THIRD-PARTY SERVICES
              </h2>
              <p className="mb-4">
                We may share data with trusted third parties who assist in operating our service:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Cloud infrastructure providers (AWS, Google Cloud)</li>
                <li>Payment processors (Stripe)</li>
                <li>Analytics services</li>
                <li>Customer support tools</li>
              </ul>
              <p className="mt-4">
                All third parties are contractually required to protect your data and use it only for specified purposes.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                CHILDREN'S PRIVACY
              </h2>
              <p>
                Our service is not intended for children under 13. We do not knowingly collect personal information from children under 13. If you believe we have collected such information, please contact us immediately.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                CHANGES TO THIS POLICY
              </h2>
              <p>
                We may update this privacy policy from time to time. We will notify you of any changes by posting the new policy on this page and updating the "Last updated" date. You are advised to review this policy periodically for any changes.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                CONTACT US
              </h2>
              <p>
                If you have any questions about this Privacy Policy, please contact us:
              </p>
              <ul className="mt-4 space-y-2">
                <li>Email: privacy@surf.live</li>
                <li>Address: 548 Market St, Suite 12345, San Francisco, CA 94104</li>
              </ul>
            </section>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border px-4 sm:px-6 py-6 sm:py-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          <span className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">
            © 2026 Surf. All rights reserved.
          </span>
          <div className="flex gap-4 sm:gap-6">
            <Link href="/privacy" className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Privacy</Link>
            <Link href="/terms" className="text-muted-foreground hover:text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
