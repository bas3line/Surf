import { Geist, Geist_Mono, Lora, Bebas_Neue, Space_Grotesk } from "next/font/google";

import { ThemeAndQueryProviders } from "@/components/providers/theme-and-query";
import { siteConfig } from "@/lib/site";
import "@surf/ui/globals.css";
import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const fontLora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
});

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.name} - AI-Native Video Conferencing`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
  keywords: [
    "Surf",
    "Surf Meet",
    "AI video conferencing",
    "AI meeting app",
    "video call AI",
    "smart meetings",
    "AI transcription",
    "meeting assistant",
    "open source video call",
    "Zoom alternative",
    "Google Meet alternative",
    "Microsoft Teams alternative",
    "AI-native meetings",
    "real-time transcription",
    "video conferencing platform",
    "collaborative meetings",
    "free video conferencing",
    "online meetings",
  ],
  creator: siteConfig.links.author,
  authors: [
    {
      name: siteConfig.links.author,
      url: siteConfig.links.authorSite,
    },
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/logo.avif",
    shortcut: "/logo.avif",
    apple: "/logo.avif",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteConfig.url,
    title: `${siteConfig.name} - AI-Native Video Conferencing`,
    description: siteConfig.description,
    siteName: siteConfig.name,
    images: [
      {
        url: siteConfig.ogImage,
        width: 1536,
        height: 1024,
        alt: "Surf - AI-Native Video Conferencing Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} - AI-Native Video Conferencing`,
    description: siteConfig.description,
    images: [siteConfig.ogImage],
    creator: siteConfig.links.x,
    site: siteConfig.links.x,
  },
  alternates: {
    canonical: siteConfig.url,
  },
  manifest: `${siteConfig.url}/site.webmanifest`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Blocking script MUST come first - adds class before any CSS is evaluated */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('surf-assets-loaded')==='true'){document.documentElement.classList.add('assets-loaded')}}catch(e){}})()`,
          }}
        />
        {/*
          Critical loading styles - highest priority to prevent any flash:
          1. When #home-main-content exists, body inherits theme background
          2. Home content hidden by default
          3. Show when assets-loaded or loading-complete
        */}
        <style
          dangerouslySetInnerHTML={{
            __html: `#home-main-content{visibility:hidden}html.assets-loaded #home-main-content,html.loading-complete #home-main-content{visibility:visible}`,
          }}
        />
      </head>
      <body
        className={`${fontSans.variable} ${fontLora.variable} ${fontMono.variable} ${bebasNeue.variable} ${spaceGrotesk.variable} custom_scrollbar font-sans antialiased transition-all duration-300`}
      >
        <ThemeAndQueryProviders>
          <div className="size-full">{children}</div>
          {/* <Databuddy
            clientId="ciU4COouaNeeu56duBjT7"
            trackHashChanges={true}
            trackAttributes={true}
            trackOutgoingLinks={true}
            trackInteractions={true}
            trackEngagement={true}
            trackScrollDepth={true}
            trackExitIntent={true}
            trackBounceRate={true}
            trackWebVitals={true}
            trackErrors={true}
            enableBatching={true}
          /> */}
        </ThemeAndQueryProviders>
      </body>
    </html>
  );
}
