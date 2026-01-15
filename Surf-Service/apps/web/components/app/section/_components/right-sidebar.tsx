import * as React from "react";

import { useCallContext } from "@/contexts/call-context";
import { Icons } from "@surf/ui/components/icons";
import { Input } from "@surf/ui/components/input";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
} from "@surf/ui/components/sidebar";
import { cn } from "@surf/ui/lib/utils";
import { AnimatePresence, motion, type Transition } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import Contacts from "../../section/contacts";
import Notifications from "../../section/notifications";
import RecentCalls from "../../section/recent-call";
import ScheduleSection from "../../section/schedule-section";

const TRANSITION: Transition = {
  type: "spring",
  bounce: 0,
  duration: 0.5,
  ease: "easeInOut",
};

const KEY = "CALLSECTION";

const SECTIONS = [
  { title: "Call", icon: Icons.phoneIcon, component: RecentCalls },
  { title: "Schedule", icon: Icons.scheduleIcon, component: ScheduleSection },
  { title: "Contacts", icon: Icons.contactsIcon, component: Contacts },
  {
    title: "Notifications",
    icon: Icons.notificationsIcon,
    component: Notifications,
  },
];

const DEFAULT_SECTION_KEY = SECTIONS[0]?.title.toLowerCase() || "call";

export function SidebarRight({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  const [activeKey, setActiveKey] = useState<string>(DEFAULT_SECTION_KEY);
  const { state } = useCallContext();

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const key = searchParams?.get(KEY);
    if (key) {
      setActiveKey(key);
    }
  }, [searchParams, setActiveKey]);

  const handleSectionChange = useCallback(
    (key: string) => {
      setActiveKey(key);
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set(KEY, key);
      router.replace(`?${params.toString()}`);
    },
    [router, searchParams, setActiveKey]
  );

  const characters = useMemo(() => {
    const entities = activeKey.split("").map((ch) => ch.toLowerCase());
    const characters = [];

    for (let index = 0; index < entities.length; index++) {
      const entity = entities[index];
      const count = entities.slice(0, index).filter((e) => e === entity).length;

      characters.push({
        id: `${entity}${count + 1}`,
        label: characters.length === 0 ? entity?.toUpperCase() : entity,
      });
    }

    return characters;
  }, [activeKey]);

  const ActiveComponent = useMemo(() => {
    const section = SECTIONS.find(
      (s) => s.title.toLowerCase() === activeKey
    );
    return section?.component || null;
  }, [activeKey]);

  return (
    <Sidebar
      {...props}
      className={cn("sticky top-0 h-svh w-[350px] border-l border-white/10")}
    >
      <SidebarHeader className="border-b border-white/5">
        <ExpandableTabs
          sectionKey={activeKey}
          handleSectionChange={handleSectionChange}
        />
        <Input
          placeholder={`Search ${activeKey} ...`}
          className="rounded-xl border-white/10 bg-white/[0.02] placeholder:text-white/30 focus:border-white/20"
        />
      </SidebarHeader>
      <SidebarContent className="p-4">
        <div className="mb-4 flex items-center gap-2">
          <div className="h-px w-4 bg-white/20" />
          <p className="flex text-white/60 text-xs font-medium uppercase tracking-wider">
            <AnimatePresence mode="popLayout">
              {characters.map((character) => (
                <motion.span
                  key={character.id}
                  layoutId={character.id}
                  layout="position"
                  className="inline-block"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={TRANSITION}
                >
                  {character.label}
                </motion.span>
              ))}
            </AnimatePresence>
          </p>
        </div>
        {ActiveComponent && <ActiveComponent />}
      </SidebarContent>
    </Sidebar>
  );
}

interface ExpandableTabsProps {
  sectionKey: string;
  handleSectionChange: (key: string) => void;
}

const ExpandableTabs = ({
  sectionKey,
  handleSectionChange,
}: ExpandableTabsProps) => {
  const buttonVariants = {
    initial: {
      gap: 0,
    },
    animate: (isSelected: boolean) => ({
      gap: isSelected ? ".5rem" : 0,
    }),
  };

  const spanVariants = {
    initial: { width: 0, opacity: 0 },
    animate: { width: "auto", opacity: 1 },
    exit: { width: 0, opacity: 0 },
  };

  return (
    <div className="flex gap-1 rounded-xl bg-white/[0.02] p-1 border border-white/5">
      {SECTIONS.map((section) => {
        const isActive = sectionKey === section.title.toLowerCase();
        return (
          <motion.button
            key={section.title}
            variants={buttonVariants}
            initial={false}
            animate="animate"
            custom={isActive}
            onClick={() => handleSectionChange(section.title.toLowerCase())}
            transition={TRANSITION}
            className={cn(
              "flex h-8 flex-1 items-center justify-center rounded-lg px-2 transition-colors cursor-pointer",
              isActive
                ? "bg-white/10 text-white"
                : "bg-transparent text-white/40 hover:text-white/60 hover:bg-white/5"
            )}
          >
            {<section.icon className="size-4" />}
            <AnimatePresence initial={false}>
              {isActive && (
                <motion.span
                  variants={spanVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={TRANSITION}
                  className="overflow-hidden whitespace-pre text-sm"
                >
                  {section.title}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        );
      })}
    </div>
  );
};
