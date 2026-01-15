import { HeroSection } from "../(home)/_components/hero-section";

export default function HomePage() {
  return (
    <>
      {/* Preload critical images for faster LCP */}
      <link rel="preload" as="image" href="/images/hero.avif" />
      <link rel="preload" as="image" href="/images/mhero.avif" media="(max-width: 768px)" />
      <HeroSection />
    </>
  );
}

