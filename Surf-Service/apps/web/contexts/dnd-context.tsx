"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";

interface DNDSettings {
  enabled: boolean;
  muteNotifications: boolean;
  muteChannels: boolean;
  showStatusIndicator: boolean;
  scheduledEnd: string | null; // ISO date string
  allowedContacts: string[]; // User IDs that can still reach you
}

interface DNDContextValue {
  isEnabled: boolean;
  settings: DNDSettings;
  enable: (duration?: number) => void; // duration in minutes
  disable: () => void;
  toggle: () => void;
  updateSettings: (settings: Partial<DNDSettings>) => void;
  timeRemaining: number | null; // milliseconds remaining, null if not scheduled
}

const defaultSettings: DNDSettings = {
  enabled: false,
  muteNotifications: true,
  muteChannels: true,
  showStatusIndicator: true,
  scheduledEnd: null,
  allowedContacts: [],
};

const DNDContext = createContext<DNDContextValue | null>(null);

export function DNDProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<DNDSettings>(defaultSettings);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);

  // Load settings from localStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") return;

    const stored = localStorage.getItem("dnd-settings");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setSettings(parsed);

        // Check if scheduled end has passed
        if (parsed.scheduledEnd) {
          const endTime = new Date(parsed.scheduledEnd).getTime();
          if (Date.now() > endTime) {
            // DND period has ended
            const newSettings = { ...parsed, enabled: false, scheduledEnd: null };
            setSettings(newSettings);
            localStorage.setItem("dnd-settings", JSON.stringify(newSettings));
          }
        }
      } catch (e) {
        console.error("Failed to parse DND settings:", e);
      }
    }
  }, []);

  // Update timer for scheduled end
  useEffect(() => {
    if (!settings.scheduledEnd) {
      setTimeRemaining(null);
      return;
    }

    const endTime = new Date(settings.scheduledEnd).getTime();

    const updateTimer = () => {
      const remaining = endTime - Date.now();
      if (remaining <= 0) {
        // Time's up, disable DND
        const newSettings = { ...settings, enabled: false, scheduledEnd: null };
        setSettings(newSettings);
        localStorage.setItem("dnd-settings", JSON.stringify(newSettings));
        setTimeRemaining(null);
      } else {
        setTimeRemaining(remaining);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [settings.scheduledEnd]);

  // Persist settings to localStorage
  const saveSettings = useCallback((newSettings: DNDSettings) => {
    setSettings(newSettings);
    if (typeof window !== "undefined") {
      localStorage.setItem("dnd-settings", JSON.stringify(newSettings));
      // Dispatch event for cross-component sync
      window.dispatchEvent(new Event("dnd-changed"));
    }
  }, []);

  const enable = useCallback((duration?: number) => {
    const newSettings: DNDSettings = {
      ...settings,
      enabled: true,
      scheduledEnd: duration
        ? new Date(Date.now() + duration * 60 * 1000).toISOString()
        : null,
    };
    saveSettings(newSettings);
  }, [settings, saveSettings]);

  const disable = useCallback(() => {
    const newSettings: DNDSettings = {
      ...settings,
      enabled: false,
      scheduledEnd: null,
    };
    saveSettings(newSettings);
  }, [settings, saveSettings]);

  const toggle = useCallback(() => {
    if (settings.enabled) {
      disable();
    } else {
      enable();
    }
  }, [settings.enabled, enable, disable]);

  const updateSettings = useCallback((updates: Partial<DNDSettings>) => {
    const newSettings: DNDSettings = { ...settings, ...updates };
    saveSettings(newSettings);
  }, [settings, saveSettings]);

  const value: DNDContextValue = {
    isEnabled: settings.enabled,
    settings,
    enable,
    disable,
    toggle,
    updateSettings,
    timeRemaining,
  };

  return <DNDContext.Provider value={value}>{children}</DNDContext.Provider>;
}

export function useDND() {
  const context = useContext(DNDContext);
  if (!context) {
    throw new Error("useDND must be used within a DNDProvider");
  }
  return context;
}

// Helper hook to check if DND should block a notification
export function useDNDCheck(senderId?: string) {
  const { isEnabled, settings } = useDND();

  if (!isEnabled) return false;
  if (senderId && settings.allowedContacts.includes(senderId)) return false;

  return true;
}
