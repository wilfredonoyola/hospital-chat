'use client';

import { SessionGuard } from '@/features/auth/SessionGuard';
import { ChatScreen } from '@/features/chat/ChatScreen';

/**
 * The app/ layer is the only one that composes features together: the chat is
 * protected by the auth guard without one feature importing the other.
 */
export function ProtectedChat() {
  return (
    <SessionGuard>
      <ChatScreen />
    </SessionGuard>
  );
}
