"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { CALLS_QUERY, CONTACTS_QUERY } from "@/lib/QUERIES";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@surf/ui/components/command";
import { UserProfile } from "@surf/ui/components/use-profile";
import {
  Search,
  Users,
  Video,
  Phone,
  Calendar,
  Settings,
  User,
  Hash,
  ArrowRight,
  Command,
} from "lucide-react";
import { cn } from "@surf/ui/lib/utils";

interface GlobalSearchProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function GlobalSearch({ open, onOpenChange }: GlobalSearchProps) {
  const [isOpen, setIsOpen] = useState(open ?? false);
  const [search, setSearch] = useState("");
  const router = useRouter();

  // Sync with external open state
  useEffect(() => {
    if (open !== undefined) {
      setIsOpen(open);
    }
  }, [open]);

  // Handle keyboard shortcut
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        onOpenChange?.(!isOpen);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [isOpen, onOpenChange]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setIsOpen(open);
      onOpenChange?.(open);
      if (!open) {
        setSearch("");
      }
    },
    [onOpenChange]
  );

  const { data: calls } = useQuery({
    queryKey: ["calls"],
    queryFn: CALLS_QUERY.getCalls,
    enabled: isOpen,
  });

  const { data: contactsData } = useQuery({
    queryKey: ["contacts"],
    queryFn: CONTACTS_QUERY.getContacts,
    enabled: isOpen,
  });

  const contacts = contactsData?.contacts || [];

  // Filter results based on search
  const filteredCalls =
    calls?.filter((call: any) =>
      call.name.toLowerCase().includes(search.toLowerCase())
    ) || [];

  const filteredContacts =
    contacts?.filter(
      (contact: any) =>
        contact.name?.toLowerCase().includes(search.toLowerCase()) ||
        contact.email?.toLowerCase().includes(search.toLowerCase())
    ) || [];

  const quickActions = [
    {
      label: "Start a new call",
      icon: Video,
      action: () => {
        handleOpenChange(false);
        // This would open the start call modal
        window.dispatchEvent(new CustomEvent("open-modal", { detail: "start-call" }));
      },
    },
    {
      label: "Schedule a meeting",
      icon: Calendar,
      action: () => {
        handleOpenChange(false);
        router.push("/app/schedule");
      },
    },
    {
      label: "Go to settings",
      icon: Settings,
      action: () => {
        handleOpenChange(false);
        router.push("/app/settings");
      },
    },
  ];

  const navigateTo = (path: string) => {
    handleOpenChange(false);
    router.push(path);
  };

  return (
    <CommandDialog open={isOpen} onOpenChange={handleOpenChange}>
      <CommandInput
        placeholder="Search calls, contacts..."
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>
          <div className="flex flex-col items-center gap-2 py-6">
            <Search className="h-8 w-8 text-white/20" />
            <p className="text-sm text-white/40">No results found</p>
          </div>
        </CommandEmpty>

        {/* Quick Actions */}
        {!search && (
          <>
            <CommandGroup heading="Quick Actions">
              {quickActions.map((action) => (
                <CommandItem
                  key={action.label}
                  onSelect={action.action}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <div className="rounded-md bg-white/10 p-1.5">
                    <action.icon className="h-4 w-4 text-white/60" />
                  </div>
                  <span>{action.label}</span>
                  <ArrowRight className="ml-auto h-3 w-3 text-white/30" />
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Calls */}
        {filteredCalls.length > 0 && (
          <>
            <CommandGroup heading="Recent Calls">
              {filteredCalls.slice(0, 5).map((call: any) => (
                <CommandItem
                  key={call.id}
                  onSelect={() => navigateTo(`/app/call/${call.id}`)}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <div className="rounded-md bg-white/10 p-1.5">
                    <Video className="h-4 w-4 text-white/60" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm">{call.name}</p>
                    <p className="text-xs text-white/40">
                      {call.participants?.length || 0} participants
                    </p>
                  </div>
                  <Phone className="h-3 w-3 text-white/30" />
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Contacts */}
        {filteredContacts.length > 0 && (
          <CommandGroup heading="Contacts">
            {filteredContacts.slice(0, 5).map((contact: any) => (
              <CommandItem
                key={contact.contactId}
                onSelect={() => navigateTo("/app/contacts")}
                className="flex items-center gap-3 cursor-pointer"
              >
                <UserProfile
                  name={contact.name || contact.email}
                  url={contact.profilePictureUrl}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm">{contact.name || "Unknown"}</p>
                  <p className="text-xs text-white/40">{contact.email}</p>
                </div>
                <User className="h-3 w-3 text-white/30" />
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {/* Navigation shortcuts */}
        {!search && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Navigation">
              <CommandItem
                onSelect={() => navigateTo("/app")}
                className="flex items-center gap-3 cursor-pointer"
              >
                <Hash className="h-4 w-4 text-white/40" />
                <span>Home</span>
              </CommandItem>
              <CommandItem
                onSelect={() => navigateTo("/app/contacts")}
                className="flex items-center gap-3 cursor-pointer"
              >
                <User className="h-4 w-4 text-white/40" />
                <span>Contacts</span>
              </CommandItem>
              <CommandItem
                onSelect={() => navigateTo("/app/analytics")}
                className="flex items-center gap-3 cursor-pointer"
              >
                <Hash className="h-4 w-4 text-white/40" />
                <span>Analytics</span>
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>

      {/* Footer hint */}
      <div className="border-t border-white/10 px-3 py-2">
        <p className="text-xs text-white/30">
          Press{" "}
          <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-white/50">
            <Command className="inline h-3 w-3" />K
          </kbd>{" "}
          to toggle search
        </p>
      </div>
    </CommandDialog>
  );
}

// Search trigger button component
export function GlobalSearchTrigger({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [isMac, setIsMac] = useState<boolean | null>(null);

  useEffect(() => {
    setIsMac(/(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent));
  }, []);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          "flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-sm text-white/40 transition-colors hover:bg-white/[0.05] hover:text-white/60",
          className
        )}
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Search...</span>
        <kbd className="ml-auto hidden rounded bg-white/10 px-1.5 py-0.5 text-xs sm:inline">
          {isMac === null ? 'K' : isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <GlobalSearch open={open} onOpenChange={setOpen} />
    </>
  );
}
