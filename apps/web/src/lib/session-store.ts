import type { LoginResponse } from '@hospital-chat/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SessionState {
  token: string | null;
  user: LoginResponse['user'] | null;
  /** Epoch in milliseconds. */
  expiresAt: number | null;
  signIn: (login: LoginResponse) => void;
  signOut: () => void;
}

/**
 * Session in sessionStorage, not localStorage: it is cleared when the tab
 * closes, which is what you want on a shared PC (threat A4). The XSS risk and
 * why it is not an httpOnly cookie are covered in ADR 0005.
 */
export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      expiresAt: null,
      signIn: (login) =>
        set({
          token: login.accessToken,
          user: login.user,
          expiresAt: Date.now() + login.expiresIn * 1000,
        }),
      signOut: () => set({ token: null, user: null, expiresAt: null }),
    }),
    {
      name: 'hospital-chat-session',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
);

export function isSessionValid(state: Pick<SessionState, 'token' | 'expiresAt'>): boolean {
  return !!state.token && !!state.expiresAt && state.expiresAt > Date.now();
}
