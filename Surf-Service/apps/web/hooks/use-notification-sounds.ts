import { useEffect, useRef, useCallback, useState } from 'react';

interface UseNotificationSoundsProps {
  enabled?: boolean;
}

export function useNotificationSounds({ enabled: initialEnabled = true }: UseNotificationSoundsProps = {}) {
  const joinSoundRef = useRef<HTMLAudioElement | null>(null);
  const leaveSoundRef = useRef<HTMLAudioElement | null>(null);
  const [enabled, setEnabled] = useState(initialEnabled);

  useEffect(() => {
    // Check localStorage for user preference
    const stored = localStorage.getItem('notificationSounds');
    if (stored !== null) {
      setEnabled(stored === 'true');
    }
  }, []);

  useEffect(() => {
    // Create audio elements for join and leave sounds
    // Using existing sound files in the project
    joinSoundRef.current = new Audio('/sounds/notification-sound.mp3');
    leaveSoundRef.current = new Audio('/sounds/door-knocking.mp3');

    // Set volume
    if (joinSoundRef.current) joinSoundRef.current.volume = 0.4;
    if (leaveSoundRef.current) leaveSoundRef.current.volume = 0.4;

    return () => {
      joinSoundRef.current = null;
      leaveSoundRef.current = null;
    };
  }, []);

  const playJoinSound = useCallback(() => {
    if (enabled && joinSoundRef.current) {
      joinSoundRef.current.currentTime = 0;
      joinSoundRef.current.play().catch((error) => {
        console.error('Failed to play join sound:', error);
      });
    }
  }, [enabled]);

  const playLeaveSound = useCallback(() => {
    if (enabled && leaveSoundRef.current) {
      leaveSoundRef.current.currentTime = 0;
      leaveSoundRef.current.play().catch((error) => {
        console.error('Failed to play leave sound:', error);
      });
    }
  }, [enabled]);

  const toggleSounds = useCallback(() => {
    const newValue = !enabled;
    setEnabled(newValue);
    localStorage.setItem('notificationSounds', String(newValue));
    return newValue;
  }, [enabled]);

  return {
    playJoinSound,
    playLeaveSound,
    enabled,
    toggleSounds,
  };
}
