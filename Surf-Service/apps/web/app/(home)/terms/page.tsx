import Link from "next/link"

export default function TermsPage() {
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
            TERMS OF SERVICE
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)] mb-8 sm:mb-12">
            Last updated: December 2026
          </p>

          <div className="space-y-8 sm:space-y-12 text-muted-foreground text-sm sm:text-base font-[family-name:var(--font-space-grotesk)]">
            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                AGREEMENT TO TERMS
              </h2>
              <p className="mb-4">
                These Terms of Service ("Terms") constitute a legally binding agreement between you and Surf, Inc. ("Surf", "we", "us", or "our") governing your access to and use of our video conferencing and AI transcription services.
              </p>
              <p>
                By accessing or using our Service, you agree to be bound by these Terms. If you disagree with any part of the Terms, you may not access the Service.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                DESCRIPTION OF SERVICE
              </h2>
              <p className="mb-4">
                Surf provides a cloud-based video conferencing platform with AI-powered features including:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Real-time video and audio conferencing</li>
                <li>AI-powered transcription and translation</li>
                <li>Automated meeting summaries and action items</li>
                <li>Meeting search and analytics</li>
                <li>Integration with third-party productivity tools</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                ACCOUNT REGISTRATION
              </h2>
              <p className="mb-4">
                To use certain features of the Service, you must register for an account. You agree to:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Provide accurate, current, and complete information</li>
                <li>Maintain the security of your account credentials</li>
                <li>Promptly update any information that changes</li>
                <li>Accept responsibility for all activities under your account</li>
                <li>Notify us immediately of any unauthorized access</li>
              </ul>
              <p className="mt-4">
                You must be at least 18 years old to create an account. Organizations may create accounts on behalf of their employees who are at least 13 years old.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                ACCEPTABLE USE
              </h2>
              <p className="mb-4">You agree not to use the Service to:</p>
              <ul className="list-disc list-inside space-y-2">
                <li>Violate any applicable laws or regulations</li>
                <li>Infringe on intellectual property rights of others</li>
                <li>Transmit malicious code, viruses, or harmful content</li>
                <li>Harass, abuse, or harm other users</li>
                <li>Impersonate others or misrepresent your affiliation</li>
                <li>Attempt to gain unauthorized access to our systems</li>
                <li>Interfere with or disrupt the Service</li>
                <li>Record participants without their consent where required by law</li>
                <li>Use the Service for illegal surveillance or monitoring</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                INTELLECTUAL PROPERTY
              </h2>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">Our Content</h3>
              <p className="mb-4">
                The Service and its original content, features, and functionality are owned by Surf and are protected by international copyright, trademark, patent, trade secret, and other intellectual property laws.
              </p>

              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">Your Content</h3>
              <p className="mb-4">
                You retain ownership of any content you submit, post, or display through the Service ("User Content"). By submitting User Content, you grant us a worldwide, non-exclusive, royalty-free license to use, process, and store such content solely for the purpose of providing the Service.
              </p>

              <h3 className="text-base sm:text-lg font-bold text-foreground/80 mb-1.5 sm:mb-2">AI Training</h3>
              <p>
                We may use anonymized, aggregated data to improve our AI models. Your specific meeting content is never shared with other customers or used to train models without explicit consent.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                PAYMENT TERMS
              </h2>
              <p className="mb-4">
                Paid plans are billed in advance on a monthly or annual basis. You agree to pay all fees associated with your selected plan.
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>All fees are non-refundable except as required by law</li>
                <li>We may change pricing with 30 days notice</li>
                <li>Failure to pay may result in service suspension</li>
                <li>You are responsible for all applicable taxes</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                SERVICE AVAILABILITY
              </h2>
              <p className="mb-4">
                We strive to maintain high availability but do not guarantee uninterrupted access. We may:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Perform scheduled maintenance with advance notice</li>
                <li>Make emergency changes to protect security or stability</li>
                <li>Modify or discontinue features with reasonable notice</li>
              </ul>
              <p className="mt-4">
                Enterprise customers may have specific SLA terms outlined in their service agreement.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                LIMITATION OF LIABILITY
              </h2>
              <p className="mb-4">
                TO THE MAXIMUM EXTENT PERMITTED BY LAW, SURF SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT LIMITED TO:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Loss of profits, data, or business opportunities</li>
                <li>Service interruptions or data breaches</li>
                <li>Errors in AI-generated transcriptions or summaries</li>
                <li>Actions of third parties or other users</li>
              </ul>
              <p className="mt-4">
                Our total liability shall not exceed the amount you paid us in the 12 months preceding the claim.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                INDEMNIFICATION
              </h2>
              <p>
                You agree to indemnify and hold harmless Surf and its officers, directors, employees, and agents from any claims, damages, losses, or expenses arising from your use of the Service, violation of these Terms, or infringement of any third-party rights.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                TERMINATION
              </h2>
              <p className="mb-4">
                We may terminate or suspend your account immediately, without prior notice, for:
              </p>
              <ul className="list-disc list-inside space-y-2">
                <li>Breach of these Terms</li>
                <li>Fraudulent or illegal activity</li>
                <li>Non-payment of fees</li>
                <li>Extended periods of inactivity</li>
              </ul>
              <p className="mt-4">
                You may terminate your account at any time through your account settings. Upon termination, your right to use the Service ceases immediately.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                GOVERNING LAW
              </h2>
              <p>
                These Terms shall be governed by the laws of the State of California, without regard to its conflict of law provisions. Any disputes shall be resolved in the state or federal courts located in San Francisco County, California.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                CHANGES TO TERMS
              </h2>
              <p>
                We reserve the right to modify these Terms at any time. We will provide notice of material changes via email or through the Service. Your continued use of the Service after such changes constitutes acceptance of the new Terms.
              </p>
            </section>

            <section>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-3 sm:mb-4">
                CONTACT
              </h2>
              <p>
                If you have any questions about these Terms, please contact us:
              </p>
              <ul className="mt-4 space-y-2">
                <li>Email: legal@surf.live</li>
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
            <Link href="/privacy" className="text-muted-foreground hover:text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Privacy</Link>
            <Link href="/terms" className="text-muted-foreground text-xs sm:text-sm font-[family-name:var(--font-space-grotesk)]">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
