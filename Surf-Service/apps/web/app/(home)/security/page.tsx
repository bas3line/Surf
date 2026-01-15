import Link from "next/link"

export default function SecurityPage() {
  const certifications = [
    {
      name: "SOC 2 Type II",
      description: "Independently audited for security, availability, and confidentiality",
    },
    {
      name: "GDPR Compliant",
      description: "Full compliance with European data protection regulations",
    },
    {
      name: "HIPAA Ready",
      description: "BAA available for healthcare organizations",
    },
    {
      name: "ISO 27001",
      description: "Certified information security management system",
    },
  ]

  const securityFeatures = [
    {
      category: "ENCRYPTION",
      title: "End-to-End Encryption",
      items: [
        "All meetings encrypted with AES-256-GCM",
        "TLS 1.3 for all data in transit",
        "Optional E2EE for maximum security",
        "Zero-knowledge architecture for sensitive data",
      ],
    },
    {
      category: "ACCESS CONTROL",
      title: "Enterprise SSO & Permissions",
      items: [
        "SAML 2.0 and OIDC support",
        "Okta, Azure AD, Google Workspace integration",
        "Role-based access control (RBAC)",
        "Domain-based restrictions",
      ],
    },
    {
      category: "DATA PROTECTION",
      title: "Your Data, Your Control",
      items: [
        "Data residency options (US, EU, APAC)",
        "Automatic data retention policies",
        "Right to be forgotten compliance",
        "Export all your data anytime",
      ],
    },
    {
      category: "INFRASTRUCTURE",
      title: "Hardened Infrastructure",
      items: [
        "AWS GovCloud available for government",
        "Private cloud deployment options",
        "24/7 security monitoring",
        "Regular penetration testing",
      ],
    },
  ]

  const practices = [
    {
      title: "Vulnerability Management",
      description: "Continuous vulnerability scanning, responsible disclosure program, and rapid patch deployment.",
    },
    {
      title: "Incident Response",
      description: "24/7 security team with documented incident response procedures and regular drills.",
    },
    {
      title: "Employee Security",
      description: "Background checks, security training, and least-privilege access for all employees.",
    },
    {
      title: "Vendor Assessment",
      description: "Rigorous security review for all third-party vendors and subprocessors.",
    },
  ]

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-8 py-6 flex justify-between items-center bg-background/80 backdrop-blur-md border-b border-border">
        <Link href="/home" className="text-foreground font-bold text-2xl font-[family-name:var(--font-bebas)] tracking-wider">
          SURF
        </Link>
        <div className="flex items-center gap-8">
          <Link href="/home" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-[family-name:var(--font-space-grotesk)]">Home</Link>
          <Link href="/pricing" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-[family-name:var(--font-space-grotesk)]">Pricing</Link>
          <Link href="/contact" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-[family-name:var(--font-space-grotesk)]">Contact</Link>
          <Link href="/app" className="bg-primary text-primary-foreground rounded-full px-6 py-2.5 text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]">
            Dashboard
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <div className="pt-32 pb-16 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl md:text-7xl font-bold text-foreground font-[family-name:var(--font-bebas)] tracking-wider mb-6">
            SECURITY FIRST
          </h1>
          <p className="text-xl text-muted-foreground font-[family-name:var(--font-space-grotesk)] max-w-2xl mx-auto">
            Your conversations are sensitive. We've built Surf with security at its core, not as an afterthought.
          </p>
        </div>
      </div>

      {/* Certifications */}
      <div className="px-6 pb-16">
        <div className="max-w-4xl mx-auto">
          <div className="grid md:grid-cols-4 gap-4">
            {certifications.map((cert, index) => (
              <div key={index} className="bg-muted/50 border border-border rounded-xl p-6 text-center">
                <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-muted flex items-center justify-center">
                  <svg className="w-6 h-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                  </svg>
                </div>
                <h3 className="text-foreground font-bold font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  {cert.name}
                </h3>
                <p className="text-muted-foreground text-xs font-[family-name:var(--font-space-grotesk)]">
                  {cert.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Security Features */}
      <div className="px-6 pb-24">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-8 text-center">
            SECURITY FEATURES
          </h2>
          <div className="grid md:grid-cols-2 gap-8">
            {securityFeatures.map((feature, index) => (
              <div
                key={index}
                className="bg-muted/50 border border-border rounded-2xl p-8"
              >
                <p className="text-muted-foreground text-xs uppercase tracking-[0.2em] font-[family-name:var(--font-space-grotesk)] mb-4">
                  {feature.category}
                </p>
                <h3 className="text-2xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-6">
                  {feature.title}
                </h3>
                <ul className="space-y-3">
                  {feature.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="flex items-center gap-3 text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">
                      <svg className="w-4 h-4 text-green-500/70 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Security Practices */}
      <div className="px-6 pb-24">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-8 text-center">
            SECURITY PRACTICES
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            {practices.map((practice, index) => (
              <div key={index} className="bg-muted/50 border border-border rounded-xl p-6">
                <h3 className="text-foreground font-bold font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  {practice.title}
                </h3>
                <p className="text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">
                  {practice.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Trust Center CTA */}
      <div className="px-6 pb-24">
        <div className="max-w-3xl mx-auto">
          <div className="bg-muted/50 border border-border rounded-2xl p-8 md:p-12">
            <div className="md:flex md:items-center md:justify-between">
              <div className="mb-6 md:mb-0">
                <h2 className="text-2xl font-bold text-white font-[family-name:var(--font-bebas)] tracking-wider mb-2">
                  NEED MORE DETAILS?
                </h2>
                <p className="text-muted-foreground font-[family-name:var(--font-space-grotesk)]">
                  Request our security documentation or schedule a review.
                </p>
              </div>
              <div className="flex gap-4">
                <Link
                  href="mailto:security@surf.live"
                  className="bg-primary text-primary-foreground px-6 py-3 rounded-full text-sm font-medium hover:bg-primary/90 transition-all font-[family-name:var(--font-space-grotesk)]"
                >
                  Contact Security
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Report Vulnerability */}
      <div className="px-6 pb-24">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">
            Found a security issue? Report it to{" "}
            <a href="mailto:security@surf.live" className="text-muted-foreground hover:text-foreground underline">
              security@surf.live
            </a>
            . We appreciate responsible disclosure.
          </p>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-8">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <span className="text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">
            © 2026 Surf. All rights reserved.
          </span>
          <div className="flex gap-6">
            <Link href="/privacy" className="text-muted-foreground hover:text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">Privacy</Link>
            <Link href="/terms" className="text-muted-foreground hover:text-muted-foreground text-sm font-[family-name:var(--font-space-grotesk)]">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
