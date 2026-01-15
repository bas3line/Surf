"use client";

import { useModal } from "@/hooks/use-modal";
import { useNotificationCount } from "@/hooks/use-notification-count";
import { Collapsible } from "@surf/ui/components/collapsible";
import { Icons, type IconProps } from "@surf/ui/components/icons";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuBadge,
  useSidebar,
} from "@surf/ui/components/sidebar";
import type { JSX } from "react";

export function NavMain({
  items,
  onSelect,
}: {
  items: {
    title: string;
    url: string;
    icon?: (props: IconProps) => JSX.Element;
    isActive?: boolean;
    items?: {
      title: string;
      url: string;
    }[];
  }[];
  onSelect?: (title: string) => void;
}) {
  const { onOpen } = useModal();
  const { state } = useSidebar();
  const isExpanded = state === "expanded";
  const { count: notificationCount } = useNotificationCount();

  return (
    <SidebarGroup>
      <SidebarMenu className="flex flex-col">
        <SidebarMenuItem className="mb-5">
          <SidebarMenuButton
            tooltip="Start Call"
            isActive={true}
            onClick={() => onOpen("start-call")}
            className="flex items-center justify-center gap-3 rounded-xl border border-sidebar-primary/20 !bg-sidebar-primary text-sm !font-medium backdrop-blur-sm transition-all hover:!bg-sidebar-primary/90"
          >
            <Icons.plus style={{ width: 14, height: 14 }} className="text-sidebar-primary-foreground" />
            {isExpanded && <span className="text-sidebar-primary-foreground">Start Call</span>}
          </SidebarMenuButton>
        </SidebarMenuItem>

        {items.map((item) => {
          const isNotification = item.title === "Notifications";
          const hasNotifications = isNotification && notificationCount > 0;

          return (
            <Collapsible
              key={item.title}
              asChild
              defaultOpen={item.isActive}
              className="group/collapsible"
            >
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip={isNotification && hasNotifications ? `${item.title} (${notificationCount})` : item.title}
                  isActive={item.isActive}
                  onClick={() => onSelect?.(item.title)}
                >
                  {item.icon && (
                    <div className="relative">
                      <item.icon />
                      {/* Discord-style notification badge on icon when collapsed */}
                      {hasNotifications && !isExpanded && (
                        <>
                          {/* Ping animation */}
                          <span className="absolute -top-1 -right-1 flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 text-[8px] font-bold text-white items-center justify-center">
                              {notificationCount > 9 ? "9+" : notificationCount}
                            </span>
                          </span>
                        </>
                      )}
                    </div>
                  )}
                  <span className="group-data-[collapsible=icon]:hidden">{item.title}</span>
                  {/* Badge shown when expanded */}
                  {hasNotifications && isExpanded && (
                    <SidebarMenuBadge className="bg-red-500 text-white ml-auto">
                      {notificationCount > 99 ? "99+" : notificationCount}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
