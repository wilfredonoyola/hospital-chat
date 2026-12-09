'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { logout } from '@/lib/logout';
import { isSessionValid, useSession } from '@/lib/session-store';
import { useIdleLogout } from './use-idle-logout';

const IDLE_MINUTES = Number(process.env.NEXT_PUBLIC_IDLE_MINUTES ?? 10);

/**
 * Protects a screen: without a valid session (logout, 401, expired or revoked)
 * it goes back to login and clears the data cache. It signs out after a period
 * of inactivity (shared PC, threat A4).
 *
 * This is client-side protection because the token lives in sessionStorage;
 * the evolution to an httpOnly cookie and proxy.ts is described in ADR 0006.
 */
export function SessionGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Derived boolean: the effect depends on it rather than on the session object,
  // whose identity changes on every set (and could trigger a loop).
  const valid = useSession(isSessionValid);

  useEffect(() => {
    if (!valid) {
      if (useSession.getState().token) {
        useSession.getState().signOut();
      }
      queryClient.clear();
      router.replace('/login');
    }
  }, [valid, queryClient, router]);

  useIdleLogout(IDLE_MINUTES, logout);

  return valid ? children : null;
}
