"use client";

import {
  type PropsWithChildren,
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { authClient } from "@surf/auth/auth-client";

// Define session type inline to avoid importing from @surf/auth which pulls in server-side code
type Session = {
  session: {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    userId: string;
    expiresAt: Date;
    token: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  };
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
};

type SessionContextType = Session | null;
type SessionContextValue = {
  session: SessionContextType;
  refreshSession: () => Promise<void>;
};

export const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export const SessionProvider = ({
  children,
  value,
}: PropsWithChildren<{ value?: Session }>) => {
  const [session, setSession] = useState<SessionContextType>(value || null);

  useEffect(() => {
    if (value) {
      setSession(value);
    }
  }, [value]);

  const refreshSession = useCallback(async () => {
    try {
      const { data } = await authClient.getSession();
      if (data) {
        setSession(data as Session);
      }
    } catch (error) {
      console.error("Failed to refresh session:", error);
    }
  }, []);

  return (
    <SessionContext.Provider value={{ session, refreshSession }}>
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (context === undefined) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return context.session;
};

export const useRefreshSession = () => {
  const context = useContext(SessionContext);
  if (context === undefined) {
    throw new Error("useRefreshSession must be used within a SessionProvider");
  }
  return context.refreshSession;
};
