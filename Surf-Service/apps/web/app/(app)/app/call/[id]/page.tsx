import { CallRoom } from "@/components/call/call-room";
import { CallSummary } from "@/components/call/call-summary";
import { MeetingEnded } from "@/components/call/meeting-ended";

interface CallRoomPageProps {
  params: Promise<{ id: string }>;
}

const CallRoomPage = async ({ params }: CallRoomPageProps) => {
  const { id } = await params;
  const incomingHeaders = await import("next/headers").then((mod) => mod.headers());

  let session = null;
  try {
    const cookieHeader = incomingHeaders.get("cookie");
    const response = await fetch(`${process.env.BACKEND_URL}/api/auth/get-session`, {
      cache: "no-store",
      headers: {
        'Content-Type': 'application/json',
        ...(cookieHeader && { Cookie: cookieHeader }),
      },
      credentials: "include",
    });
    if (response.ok) {
      session = await response.json();
    }
  } catch {
    // Session may be expired or invalid - continue without session
  }

  let callStatus;
  try {
    // Forward cookies from the incoming request to maintain session
    const cookieHeader = incomingHeaders.get("cookie");
    const response = await fetch(`${process.env.BACKEND_URL}/api/calls/${id}/status`, {
      cache: "no-store",
      headers: {
        'Content-Type': 'application/json',
        ...(cookieHeader && { Cookie: cookieHeader }),
      },
      credentials: "include",
    });
    if (response.ok) {
      callStatus = await response.json();
    }
  } catch (error) {
    console.error("Error fetching call status:", error);
  }

  if (callStatus?.hasEnded) {
    const isCreator = session?.user?.id === callStatus.creatorId;

    if (isCreator) {
      return <CallSummary callId={id} />;
    }

    return (
      <MeetingEnded
        callName={callStatus.name}
        endedAt={new Date(callStatus.endedAt)}
      />
    );
  }

  return <CallRoom id={id} />;
};

export default CallRoomPage;
