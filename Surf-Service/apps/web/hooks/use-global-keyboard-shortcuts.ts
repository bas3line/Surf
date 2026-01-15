import { useEffect } from "react";
import { useModal } from "./use-modal";
import { useRouter } from "next/navigation";

export function useGlobalKeyboardShortcuts() {
  const { onOpen } = useModal();
  const router = useRouter();

  useEffect(() => {
    let gPressed = false;
    let gPressedTimeout: NodeJS.Timeout | null = null;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input field
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      // Handle ? for keyboard shortcuts
      if (e.key === "?") {
        e.preventDefault();
        onOpen("keyboard-shortcuts");
        return;
      }

      // Handle g + letter combinations for navigation
      if (key === "g") {
        gPressed = true;
        gPressedTimeout = setTimeout(() => {
          gPressed = false;
        }, 1000); // Reset after 1 second
        return;
      }

      if (gPressed) {
        e.preventDefault();
        gPressed = false;
        if (gPressedTimeout) {
          clearTimeout(gPressedTimeout);
        }

        switch (key) {
          case "h":
            router.push("/app");
            break;
          case "c":
            router.push("/app/contacts");
            break;
          case "s":
            router.push("/app/schedule");
            break;
          case "r":
            router.push("/app/recordings");
            break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (gPressedTimeout) {
        clearTimeout(gPressedTimeout);
      }
    };
  }, [onOpen, router]);
}
