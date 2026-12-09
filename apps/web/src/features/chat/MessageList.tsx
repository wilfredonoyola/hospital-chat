'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSession } from '@/lib/session-store';
import type { ChatMessage } from './messages-cache';
import { MessageItem } from './MessageItem';

/** Distance from the bottom (px) beyond which the user is considered to be reading older messages. */
const NEAR_BOTTOM_PX = 80;

interface MessageListProps {
  /** From newest to oldest (as they come from the cache). */
  messages: ChatMessage[];
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}

/**
 * On screen it reads top to bottom. It only auto-scrolls if the user was
 * already at the bottom or the message is theirs; if they were reading older
 * messages, it does not move the screen and shows a new-messages notice. When
 * older messages load at the top, it keeps the reading position.
 */
export function MessageList({ messages, hasOlder, loadingOlder, onLoadOlder }: MessageListProps) {
  const userId = useSession((state) => state.user?.id);
  const listRef = useRef<HTMLOListElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  /** Content height before loading older messages, to compensate the scroll. */
  const heightBeforeLoadRef = useRef<number | null>(null);
  const [unseen, setUnseen] = useState(false);
  const ordered = [...messages].reverse();
  // Compared by id (not by object): a refetch brings new objects with the same messages.
  const newestId = messages[0]?.id;
  const newestIsMine = messages[0]?.author.id === userId;
  const oldestId = messages.at(-1)?.id;
  const hasMessages = messages.length > 0;
  const container = () => listRef.current?.parentElement ?? null;

  // The scroll container is the list's parent (.channel__body).
  useEffect(() => {
    const element = container();
    if (!element) return;
    const onScroll = () => {
      const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
      nearBottomRef.current = distance < NEAR_BOTTOM_PX;
      if (nearBottomRef.current) setUnseen(false);
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => element.removeEventListener('scroll', onScroll);
    // Registered once the list exists: if the channel started empty, there was no container.
  }, [hasMessages]);

  useLayoutEffect(() => {
    if (!newestId) return;
    if (nearBottomRef.current || newestIsMine) {
      endRef.current?.scrollIntoView({ block: 'end' });
    } else {
      setUnseen(true);
    }
  }, [newestId, newestIsMine]);

  // When older messages arrive at the top, the scroll is compensated so the
  // user keeps seeing the same content instead of jumping.
  useLayoutEffect(() => {
    const element = container();
    if (element && heightBeforeLoadRef.current !== null) {
      element.scrollTop += element.scrollHeight - heightBeforeLoadRef.current;
      heightBeforeLoadRef.current = null;
    }
  }, [oldestId]);

  if (!hasMessages) {
    return <p className="empty">No messages in this department yet.</p>;
  }

  return (
    <>
      <ol ref={listRef} className="messages" aria-live="polite" aria-relevant="additions">
        {hasOlder && (
          <li className="load-older">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => {
                heightBeforeLoadRef.current = container()?.scrollHeight ?? null;
                onLoadOlder();
              }}
            >
              {loadingOlder ? 'Loading…' : 'Load older messages'}
            </button>
          </li>
        )}
        {ordered.map((message) => (
          <MessageItem key={message.id} message={message} isMine={message.author.id === userId} />
        ))}
        <div ref={endRef} />
      </ol>
      {unseen && (
        <button
          type="button"
          className="new-messages"
          onClick={() => {
            endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
            setUnseen(false);
          }}
        >
          New messages ↓
        </button>
      )}
    </>
  );
}
