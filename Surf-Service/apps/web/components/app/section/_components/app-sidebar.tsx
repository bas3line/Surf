"use client";

import { useSession } from "@/components/providers/session";
import { Icons } from "@surf/ui/components/icons";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarGroup,
  useSidebar,
} from "@surf/ui/components/sidebar";
import { useTheme } from "next-themes";
import Link from "next/link";
import * as React from "react";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { useCallContext } from "@/contexts/call-context";
import { Search, PanelLeftClose, PanelLeft, Sun, Moon } from "lucide-react";
import { DNDToggle } from "@/components/app/dnd-toggle";
import { useEffect, useState } from "react";

function SidebarToggleButton({ shortcut }: { shortcut: string }) {
  const { toggleSidebar, state } = useSidebar();
  const isCollapsed = state === "collapsed";

  return (
    <SidebarMenuButton
      tooltip={`${isCollapsed ? "Expand" : "Collapse"} Sidebar (${shortcut})`}
      onClick={toggleSidebar}
      className="flex items-center gap-2"
    >
      {isCollapsed ? (
        <PanelLeft className="h-4 w-4" />
      ) : (
        <PanelLeftClose className="h-4 w-4" />
      )}
      <span className="group-data-[state=collapsed]:hidden">
        {isCollapsed ? "Expand" : "Collapse"}
      </span>
      <kbd className="ml-auto hidden rounded bg-muted px-1.5 py-0.5 text-xs group-data-[state=expanded]:inline">
        {shortcut}
      </kbd>
    </SidebarMenuButton>
  );
}

function ThemeToggleSidebarButton() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  if (!mounted) {
    return (
      <SidebarMenuButton tooltip="Toggle Theme" className="flex items-center gap-2">
        <div className="h-4 w-4 animate-pulse bg-muted rounded" />
        <span className="group-data-[state=collapsed]:hidden">Theme</span>
      </SidebarMenuButton>
    );
  }

  return (
    <SidebarMenuButton
      tooltip="Toggle Theme"
      onClick={toggleTheme}
      className="flex items-center gap-2"
    >
      {theme === "dark" ? (
        <Moon className="h-4 w-4" />
      ) : (
        <Sun className="h-4 w-4" />
      )}
      <span className="group-data-[state=collapsed]:hidden">Theme</span>
    </SidebarMenuButton>
  );
}

const data = {
  navMain: [
    { title: "Home", url: "/app", icon: Icons.home },
    { title: "Call", url: "#", icon: Icons.phoneIcon },
    { title: "Schedule", url: "#", icon: Icons.scheduleIcon },
    { title: "Contacts", url: "/app/contacts", icon: Icons.contactsIcon },
    { title: "Focus Mode", url: "/app/focus", icon: Icons.focusModeIcon },
    { title: "Recordings", url: "#", icon: Icons.recordingsIcon },
    { title: "AI Notes", url: "#", icon: Icons.aiNotesIcon },
    { title: "Analytics", url: "#", icon: Icons.barChart },
    { title: "Notifications", url: "#", icon: Icons.notificationsIcon },
  ],
  navFooter: [
    {
      title: "Settings",
      url: "/app/settings",
      icon: Icons.settings,
      type: "link",
    },
  ],
};

export function AppSidebar({
  selectedSection,
  onSectionSelect,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  selectedSection: string;
  onSectionSelect: (title: string) => void;
}) {
  const session = useSession();
  const [isMac, setIsMac] = useState<boolean | null>(null);
  const navItems = data.navMain.map((item) => ({
    ...item,
    isActive: item.title === selectedSection,
  }));

  const { state } = useCallContext();

  useEffect(() => {
    setIsMac(/(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent));
  }, []);

  if (!session?.user) {
    return null;
  }

  const searchShortcut = isMac === null ? 'K' : isMac ? '⌘K' : 'Ctrl K';
  const sidebarShortcut = isMac === null ? 'S' : isMac ? '⌘S' : 'Ctrl S';

  return (
    <Sidebar collapsible={state.joined ? "offcanvas" : "icon"} {...props}>
      <SidebarHeader>
        <NavUser
          user={{
            name: session.user.name,
            email: session.user.email,
            avatar: session.user.image || "/avatars/default.jpg",
          }}
        />
      </SidebarHeader>
      <SidebarContent>
        {/* Search Button */}
        <SidebarGroup className="p-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={`Search (${searchShortcut})`}
                onClick={() => {
                  // Trigger global search via keyboard event
                  document.dispatchEvent(
                    new KeyboardEvent("keydown", {
                      key: "k",
                      metaKey: true,
                      bubbles: true,
                    })
                  );
                }}
                className="flex items-center gap-2 rounded-lg border border-border bg-card/50 text-muted-foreground hover:bg-muted hover:text-foreground group-data-[state=expanded]:px-3 group-data-[state=expanded]:py-2"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left text-sm group-data-[collapsible=icon]:hidden">Search...</span>
                <kbd className="hidden rounded bg-muted px-1.5 py-0.5 text-xs group-data-[state=expanded]:inline">
                  {searchShortcut}
                </kbd>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <NavMain items={navItems} onSelect={onSectionSelect} />
      </SidebarContent>
      <SidebarFooter className="space-y-1">
        {/* Settings */}
        <SidebarMenu>
          {data.navFooter.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton tooltip={item.title} asChild>
                <Link href={item.url || ""}>
                  {item.icon && <item.icon />}
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
        {/* Theme Toggle */}
        <SidebarMenu>
          <SidebarMenuItem>
            <ThemeToggleSidebarButton />
          </SidebarMenuItem>
        </SidebarMenu>
        {/* Do Not Disturb Toggle */}
        <SidebarMenu>
          <SidebarMenuItem>
            <DNDToggle className="w-full justify-start px-2" />
          </SidebarMenuItem>
        </SidebarMenu>
        {/* Sidebar Toggle */}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarToggleButton shortcut={sidebarShortcut} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
