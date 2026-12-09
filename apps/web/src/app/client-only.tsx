'use client';

import dynamic from 'next/dynamic';

/**
 * The session lives in sessionStorage, which does not exist on the server. These
 * screens render only on the client so the server HTML does not differ from
 * the browser's first render (hydration mismatch).
 */
export const ChatScreenClient = dynamic(
  () => import('./chat/ProtectedChat').then((module) => module.ProtectedChat),
  { ssr: false },
);

export const LoginScreenClient = dynamic(
  () => import('@/features/auth/LoginScreen').then((module) => module.LoginScreen),
  { ssr: false },
);
