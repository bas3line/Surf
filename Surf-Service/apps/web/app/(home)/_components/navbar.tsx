"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Icons } from "@surf/ui/components/icons";
import { siteConfig } from "@/lib/site";
import { Menu, X, ArrowRight, Sparkles } from "lucide-react";

const links = [
  {
    label: "Github",
    href: siteConfig.links.github,
    icon: Icons.github,
  },
  {
    label: "Discord",
    href: siteConfig.links.discord,
    icon: Icons.discord,
  },
  {
    label: "X",
    href: siteConfig.links.x,
    icon: Icons.x,
  },
];

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* Top announcement bar */}
      <div className="border-b border-white/5 bg-white/[0.02] backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] items-center justify-center gap-2 px-6 py-2">
          <Sparkles className="h-3 w-3 text-white/50" />
          <span className="text-xs text-white/50">
            Now in beta — Get early access
          </span>
          <Link
            href="/app"
            className="group inline-flex items-center gap-1 text-xs font-medium text-white/70 transition-colors hover:text-white"
          >
            Try it free
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      {/* Main navbar */}
      <div
        className={`transition-all duration-300 ${
          scrolled
            ? "border-b border-white/10 bg-black/80 backdrop-blur-xl"
            : "bg-transparent"
        }`}
      >
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4 md:px-12">
          {/* Logo */}
          <Link href="/home" className="group flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-white/10 transition-all group-hover:bg-white/15">
              <Image
                src="/logo.avif"
                alt="Logo"
                width={20}
                height={20}
                className="relative z-10"
              />
              <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              Surf
            </span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden items-center gap-1 md:flex">
            {links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                target="_blank"
                className="group relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/50 transition-all hover:bg-white/5 hover:text-white"
              >
                <link.icon className="h-4 w-4" />
                <span className="hidden lg:inline">{link.label}</span>
              </Link>
            ))}

            <div className="mx-3 h-4 w-px bg-white/10" />

            <Link href="/app">
              <button className="group relative inline-flex items-center gap-2 overflow-hidden rounded-lg bg-white px-4 py-2 text-sm font-medium text-black transition-all hover:bg-white/90">
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </Link>
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="relative flex h-10 w-10 items-center justify-center rounded-lg bg-white/5 text-white transition-colors hover:bg-white/10 md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        className={`absolute left-0 right-0 top-full overflow-hidden border-b border-white/10 bg-black/95 backdrop-blur-xl transition-all duration-300 md:hidden ${
          menuOpen ? "max-h-[400px] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <div className="px-6 py-6">
          <div className="mb-6 space-y-1">
            {links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                target="_blank"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-lg px-4 py-3 text-white/70 transition-colors hover:bg-white/5 hover:text-white"
              >
                <link.icon className="h-5 w-5" />
                <span>{link.label}</span>
              </Link>
            ))}
          </div>

          <Link href="/app" onClick={() => setMenuOpen(false)}>
            <button className="group flex w-full items-center justify-center gap-2 rounded-lg bg-white py-3 text-base font-medium text-black transition-all hover:bg-white/90">
              Get Started
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
