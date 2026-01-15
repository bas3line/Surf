import { useEffect, useCallback } from 'react';

interface UseKeyboardShortcutsProps {
  onToggleMic?: () => void;
  onToggleCamera?: () => void;
  onLeave?: () => void;
  enabled?: boolean;
}

export function useKeyboardShortcuts({
  onToggleMic,
  onToggleCamera,
  onLeave,
  enabled = true,
}: UseKeyboardShortcutsProps = {}) {
  const handleKeyPress = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return;

      // Ignore if user is typing in an input field
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      switch (event.key.toLowerCase()) {
        case 'm':
          event.preventDefault();
          onToggleMic?.();
          break;
        case 'v':
          event.preventDefault();
          onToggleCamera?.();
          break;
        case 'l':
          event.preventDefault();
          if (onLeave && window.confirm('Are you sure you want to leave the call?')) {
            onLeave();
          }
          break;
      }
    },
    [enabled, onToggleMic, onToggleCamera, onLeave]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [handleKeyPress]);

  return {
    shortcuts: [
      { key: 'M', action: 'Toggle Mute' },
      { key: 'V', action: 'Toggle Video' },
      { key: 'L', action: 'Leave Call' },
    ],
  };
}
