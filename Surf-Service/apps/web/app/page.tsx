import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";

export default async function RootPage() {
  // Check for session cookie
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("__Secure-better-auth.session_token")
    || cookieStore.get("better-auth.session_token")
    || cookieStore.get("__Secure-better-auth.session_data")
    || cookieStore.get("better-auth.session_data");

  // If user has a session, redirect to /app
  if (sessionToken) {
    redirect("/app");
  }

  // If no session, redirect to /home (landing page)
  redirect("/home");
}

