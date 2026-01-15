"use client";

import { authClient } from "@surf/auth/auth-client";
import { LoadingButton } from "@surf/ui/components/loading-button";
import { Icons } from "@surf/ui/components/icons";
import { useState } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { useSearchParams } from "next/navigation";

const SocialButton = () => {
  const [isLoading, setIsLoading] = useState(false);
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || process.env.NEXT_PUBLIC_CALLBACK_URL;

  const handleGoogleLogin = async () => {
    try {
      setIsLoading(true);
      await authClient.signIn.social({
        provider: "google",
        callbackURL: callbackUrl,
      });
    } catch (error) {
      alertToast.error("Failed to sign in with Google");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <LoadingButton
      loading={isLoading}
      onClick={handleGoogleLogin}
      className="px-10"
      disabled={isLoading}
    >
      <Icons.google className="h-4 w-4" />
      Continue with Google
    </LoadingButton>
  );
};

export default SocialButton;
