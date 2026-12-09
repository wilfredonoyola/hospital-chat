import type { MessageView } from '@hospital-chat/shared';
import type { InfiniteData } from '@tanstack/react-query';

/** On-screen message: it may be optimistic (not yet confirmed by the server). */
export type ChatMessage = MessageView & { pending?: boolean };

/** Channel page in the cache (same shape as MessagePage, with optimistic messages). */
export interface ChatPage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export type ChannelCache = InfiniteData<ChatPage, string | null>;

const newestFirst = (a: ChatMessage, b: ChatMessage) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

/**
 * Adds a message without duplicating it. The same message can arrive twice:
 * through the POST response and through the socket event, in any order.
 */
export function addMessage(list: ChatMessage[] = [], message: ChatMessage): ChatMessage[] {
  if (list.some((existing) => existing.id === message.id)) {
    return list;
  }
  return [...list, message].sort(newestFirst);
}

/**
 * Replaces the optimistic message with the confirmed one. If the socket already
 * delivered the confirmed one, only the optimistic one is removed.
 */
export function confirmMessage(
  list: ChatMessage[] = [],
  tempId: string,
  confirmed: MessageView,
): ChatMessage[] {
  return addMessage(
    list.filter((message) => message.id !== tempId),
    confirmed,
  );
}

export function removeMessage(list: ChatMessage[] = [], id: string): ChatMessage[] {
  return list.filter((message) => message.id !== id);
}

/**
 * New messages (sent or received through the socket) always go to the
 * newest page: pages[0]. Older pages do not change.
 */
export function updateNewestPage(
  cache: ChannelCache | undefined,
  update: (items: ChatMessage[]) => ChatMessage[],
): ChannelCache | undefined {
  if (!cache?.pages.length) {
    return cache;
  }
  const [newest, ...older] = cache.pages;
  return { ...cache, pages: [{ ...newest, items: update(newest.items) }, ...older] };
}

/** All loaded messages, from newest to oldest. */
export function flattenPages(cache: ChannelCache | undefined): ChatMessage[] {
  return cache?.pages.flatMap((page) => page.items) ?? [];
}
