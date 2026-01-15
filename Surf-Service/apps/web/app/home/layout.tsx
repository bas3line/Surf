"use client"

import React, { useState, useEffect } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";

const HomeLayout = ({ children }: { children: React.ReactNode }) => {
  const [showLoader, setShowLoader] = useState(false)

  useEffect(() => {
    // Check if the blocking script already added the class
    const assetsLoaded = document.documentElement.classList.contains('assets-loaded')
    if (!assetsLoaded) {
      setShowLoader(true)
    }
  }, [])

  const handleLoadComplete = () => {
    // Add class to html element to show content via CSS
    document.documentElement.classList.add('loading-complete')
  }

  return (
    <>
      {showLoader && (
        <LoadingScreen onLoadComplete={handleLoadComplete} />
      )}
      <main
        id="home-main-content"
        className="relative z-0 flex min-h-screen flex-col overflow-y-auto overflow-x-hidden"
      >
        {children}
      </main>
    </>
  );
};

export default HomeLayout;

