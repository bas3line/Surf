/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@surf/ui", "motion", "@surf/auth", "@surf/db"],
  serverExternalPackages: ["pg", "postgres", "drizzle-orm"],
  images: {
    unoptimized: true,
  },
  experimental: {
    // Disable Node.js built-in localStorage (added in Node 22+)
    // to prevent SSR errors with browser-only code
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

// Polyfill localStorage for SSR on Node.js 22+
// This prevents "localStorage.getItem is not a function" errors
if (typeof globalThis.localStorage !== "undefined" && typeof globalThis.localStorage.getItem !== "function") {
  globalThis.localStorage = undefined;
}

export default nextConfig;
