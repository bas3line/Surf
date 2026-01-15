"use client";

import { AppSidebar } from "@/components/app/section/_components/app-sidebar";
import { GlobalSearch } from "@/components/app/global-search";
import { useGlobalKeyboardShortcuts } from "@/hooks/use-global-keyboard-shortcuts";
import { SidebarInset, SidebarProvider } from "@surf/ui/components/sidebar";
import { usePathname, useRouter } from "next/navigation";

const sectionMap = [
  { path: "/app", title: "Home", exact: true },
  { path: "/app/call", title: "Call" },
  { path: "/app/contacts", title: "Contacts" },
  { path: "/app/schedule", title: "Schedule" },
  { path: "/app/focus", title: "Focus Mode" },
  { path: "/app/recordings", title: "Recordings" },
  { path: "/app/ai-notes", title: "AI Notes" },
  { path: "/app/analytics", title: "Analytics" },
  { path: "/app/notifications", title: "Notifications" },
  { path: "/app/settings", title: "Settings" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // Initialize global keyboard shortcuts
  useGlobalKeyboardShortcuts();

  const selectedSection =
    sectionMap.find((s) =>
      s.exact ? pathname === s.path : pathname?.startsWith(s.path)
    )?.title || "Home";

  const handleSectionSelect = (title: string) => {
    const section = sectionMap.find((s) => s.title === title);
    if (section) {
      router.push(section.path);
    }
  };

  return (
    <SidebarProvider>
      <AppSidebar
        selectedSection={selectedSection}
        onSectionSelect={handleSectionSelect}
      />
      <SidebarInset className="bg-background">{children}</SidebarInset>
      {/* Global Search - Available on all pages via ⌘K */}
      <GlobalSearch />
    </SidebarProvider>
  );
}
