"use client";

import Link from "next/link";
import Image from "next/image";
import React, { useState, useEffect } from "react";
import { Icons } from "@surf/ui/components/icons";

const Footer = () => {
  const [currentYear, setCurrentYear] = useState<string>("");

  useEffect(() => {
    setCurrentYear(new Date().getFullYear().toString());
  }, []);

  return (
    <footer className="mt-auto w-full border-t border-border bg-background/95 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="grid grid-cols-1 gap-20 md:grid-cols-2">
          {/* Left: Brand + description + socials */}
          <div className="flex flex-col gap-4">
            <Link href="/home" className="flex items-center gap-2">
              <Image src="/logo.avif" alt="Logo" width={24} height={24} />
              <span className="font-lora text-xl text-foreground">Surf</span>
            </Link>
            <p className="text-muted-foreground text-sm">
              open source video conferencing platform, its gonna be ai native 😉
            </p>
            <div className="flex items-center gap-2">
              <Link
                href="https://github.com/surfmeet/call"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="hover:bg-muted rounded-md p-2 text-foreground transition-colors"
              >
                <Icons.github className="size-4" />
              </Link>
              <Link
                href="https://discord.gg/meets"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Discord"
                className="hover:bg-muted rounded-md p-2 text-foreground transition-colors"
              >
                <Icons.discord />
              </Link>
              <Link
                href="https://x.com/surfmeet"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="hover:bg-muted rounded-md p-2 text-foreground transition-colors"
              >
                <Icons.x className="size-4" />
              </Link>
              <Link
                href="https://linkedin.com/company/surfmeet"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="hover:bg-muted rounded-md p-2 text-foreground transition-colors"
              >
                <Icons.linkedin className="size-4" />
              </Link>
            </div>
          </div>

          {/* Right: Template sections */}
          <div className="grid grid-cols-2 gap-6 text-sm">
            <div className="flex flex-col gap-2">
              <h3 className="font-medium text-foreground">Company</h3>
              <Link href="#" className="text-muted-foreground hover:text-foreground hover:underline transition-colors">
                Blog
              </Link>
              <Link href="#" className="text-muted-foreground hover:text-foreground hover:underline transition-colors">
                About
              </Link>
            </div>
          </div>
        </div>

        <div className="text-muted-foreground mt-8 flex items-center gap-2 text-xs">
          <p>&copy; {currentYear} Surf. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
