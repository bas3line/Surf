import { Providers } from "@/components/providers";
import { ContactsProvider } from "@/components/providers/contacts";
import { SessionProvider } from "@/components/providers/session";
import { SocketProvider } from "@/components/providers/socket";
import SocketConnectionIndicator from "@/components/socket-connection-indicator";
import { CallProvider } from "@/contexts/call-context";
import { DNDProvider } from "@/contexts/dnd-context";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

const AppLayout = async ({ children }: { children: React.ReactNode }) => {
  let session = null;

  const incomingHeaders = await headers();
  const cookieHeader = incomingHeaders.get("cookie");

  // Call the API to get session instead of using auth directly
  try {
    const response = await fetch(`${process.env.BACKEND_URL}/api/auth/get-session`, {
      cache: "no-store",
      headers: {
        'Content-Type': 'application/json',
        ...(cookieHeader && { Cookie: cookieHeader }),
      },
    });

    if (response.ok) {
      const data = await response.json();
      session = data;
    }
  } catch (error) {
    // Backend may be starting up or unavailable - redirect to login
    console.error("Error fetching session:", error);
  }

  if (!session || !session.user) {
    redirect("/login");
  }

  return (
    <SocketProvider>
      <SessionProvider value={session}>
        <Providers>
          <DNDProvider>
            <CallProvider>
              <ContactsProvider>
                {children}
                <SocketConnectionIndicator />
              </ContactsProvider>
            </CallProvider>
          </DNDProvider>
        </Providers>
      </SessionProvider>
    </SocketProvider>
  );
};

export default AppLayout;
