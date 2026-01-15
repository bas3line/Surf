"use client";

import { useSidebar } from "@surf/ui/components/sidebar";
import { Button } from "@surf/ui/components/button";
import { Icons } from "@surf/ui/components/icons";

export function CloseSidebarButton({ className }: { className?: string }) {
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      className={className}
    >
      <Icons.sidebarClose className="h-4 w-4" />
    </Button>
  );
}
