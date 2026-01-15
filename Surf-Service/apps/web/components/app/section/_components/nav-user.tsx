// This file defines the user section in the sidebar, showing user info and a dropdown menu for user actions.
"use client";

import {
  BadgeCheck,
  Bell,
  ChevronsUpDown,
  CreditCard,
  LogOut,
  Sparkles,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@surf/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@surf/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@surf/ui/components/sidebar";
import { Button } from "@surf/ui/components/button";
import { authClient } from "@surf/auth/auth-client";
import { useRouter } from "next/navigation";
import { UserProfile } from "@surf/ui/components/use-profile";
import { useEffect, useState } from "react";

export function NavUser({
  user,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
  };
}) {
  const { isMobile, state } = useSidebar();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  function getInitials(name?: string) {
    if (!name) return "";
    return name
      .trim()
      .split(/\s+/)
      .map((word) => word[0]?.toUpperCase())
      .join("")
      .slice(0, 2);
  }

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push("/home");
  };

  // Prevent hydration mismatch with Radix UI's auto-generated IDs
  if (!mounted) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <Button
            className={`rounded-full py-0 h-9 ${state === "collapsed" ? "w-9 p-0 justify-center" : "ps-0"}`}
            variant="outline"
          >
            <div className={`flex aspect-square p-1.5 ${state === "collapsed" ? "h-full" : "me-0.5 h-full"}`}>
              <div className="h-full w-full rounded-full bg-muted animate-pulse" />
            </div>
            {state !== "collapsed" && (
              <span className="pr-3 bg-muted animate-pulse rounded w-16 h-4" />
            )}
          </Button>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              className={`rounded-full py-0 h-9 ${state === "collapsed" ? "w-9 p-0 justify-center" : "ps-0"}`}
              variant="outline"
            >
              <div className={`flex aspect-square p-1.5 ${state === "collapsed" ? "h-full" : "me-0.5 h-full"}`}>
                <img
                  className="h-auto w-full rounded-full"
                  src={user.avatar || "https://originui.com/avatar.jpg"}
                  alt="Profile image"
                  width={24}
                  height={24}
                  aria-hidden="true"
                />
              </div>
              {state !== "collapsed" && (
                <span className="pr-3">@{user.name?.toLowerCase().replace(/\s+/g, '') || 'user'}</span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg border border-border bg-popover p-1 shadow-xl"
            side="bottom"
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={user.avatar} alt={user.name} />
                  <AvatarFallback className="rounded-lg">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem className="rounded-md hover:bg-muted" onClick={() => router.push("/app/settings")}>
                <BadgeCheck />
                Account
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="cursor-pointer rounded-md text-destructive-foreground hover:text-destructive-foreground/80 hover:bg-muted"
            >
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
