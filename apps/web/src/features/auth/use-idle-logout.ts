'use client';

import { useEffect } from 'react';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll'] as const;

/**
 * Signs out after a period of inactivity: at the nursing station, whoever
 * walks away without signing out does not leave the chat open for the next
 * person (threat A4).
 */
export function useIdleLogout(minutes: number, onIdle: () => void): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(onIdle, minutes * 60_000);
    };

    restart();
    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, restart, { passive: true }));
    return () => {
      clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, restart));
    };
  }, [minutes, onIdle]);
}
