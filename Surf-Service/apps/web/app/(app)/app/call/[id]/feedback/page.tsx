import { CallFeedback } from "@/components/call/call-feedback";
import { redirect } from "next/navigation";

interface FeedbackPageProps {
  params: Promise<{ id: string }>;
}

const FeedbackPage = async ({ params }: FeedbackPageProps) => {
  const { id } = await params;
  const incomingHeaders = await import("next/headers").then((mod) => mod.headers());

  // Get session to ensure user is logged in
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
    // Session may be expired or invalid
  }

  if (!session?.user) {
    redirect("/login");
  }

  // Get call info
  let callInfo = null;
  try {
    const cookieHeader = incomingHeaders.get("cookie");
    const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${id}`, {
      cache: "no-store",
      headers: {
        'Content-Type': 'application/json',
        ...(cookieHeader && { Cookie: cookieHeader }),
      },
      credentials: "include",
    });
    if (response.ok) {
      const data = await response.json();
      callInfo = data.call;
    }
  } catch (error) {
    console.error("Error fetching call info:", error);
  }

  if (!callInfo) {
    redirect("/app/call");
  }

  return (
    <CallFeedback
      callId={id}
      callName={callInfo.name}
    />
  );
};

export default FeedbackPage;
