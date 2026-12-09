import type { MessageView } from '@hospital-chat/shared';
import {
  addMessage,
  confirmMessage,
  flattenPages,
  removeMessage,
  updateNewestPage,
  type ChannelCache,
  type ChatMessage,
} from './messages-cache';

function message(id: string, createdAt: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    departmentId: 'emergency',
    body: `message ${id}`,
    priority: 'NORMAL',
    createdAt,
    author: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
    ...extra,
  };
}

describe('message cache', () => {
  it('sorts from newest to oldest', () => {
    let list = addMessage([], message('a', '2026-11-12T08:00:00.000Z'));
    list = addMessage(list, message('c', '2026-11-12T08:02:00.000Z'));
    list = addMessage(list, message('b', '2026-11-12T08:01:00.000Z'));

    expect(list.map((m) => m.id)).toEqual(['c', 'b', 'a']);
  });

  it('does not duplicate a message that arrives via HTTP and via the socket', () => {
    const fromSocket = message('m1', '2026-11-12T08:00:00.000Z');
    const list = addMessage(addMessage([], fromSocket), { ...fromSocket });

    expect(list).toHaveLength(1);
  });

  it('replaces the optimistic message with the confirmed one', () => {
    const optimistic = message('temp-1', '2026-11-12T08:00:00.000Z', { pending: true });
    const confirmed: MessageView = message('m1', '2026-11-12T08:00:01.000Z');

    const list = confirmMessage([optimistic], 'temp-1', confirmed);

    expect(list).toEqual([confirmed]);
  });

  it('if the socket arrived before the POST response, there is no duplicate', () => {
    const optimistic = message('temp-1', '2026-11-12T08:00:00.000Z', { pending: true });
    const confirmed = message('m1', '2026-11-12T08:00:01.000Z');
    const afterSocket = addMessage([optimistic], confirmed);

    const list = confirmMessage(afterSocket, 'temp-1', confirmed);

    expect(list.map((m) => m.id)).toEqual(['m1']);
  });

  it('removes a failed optimistic message', () => {
    const list = removeMessage([message('temp-1', '2026-11-12T08:00:00.000Z')], 'temp-1');

    expect(list).toEqual([]);
  });

  describe('paginated cache', () => {
    const cache: ChannelCache = {
      pages: [
        { items: [message('m3', '2026-11-12T08:03:00.000Z')], nextCursor: 'c1' },
        { items: [message('m1', '2026-11-12T08:01:00.000Z')], nextCursor: null },
      ],
      pageParams: [null, 'c1'],
    };

    it('a new message goes to the newest page and leaves older pages untouched', () => {
      const updated = updateNewestPage(cache, (items) =>
        addMessage(items, message('m4', '2026-11-12T08:04:00.000Z')),
      );

      expect(updated?.pages[0].items.map((m) => m.id)).toEqual(['m4', 'm3']);
      expect(updated?.pages[1]).toBe(cache.pages[1]);
      expect(updated?.pageParams).toBe(cache.pageParams);
    });

    it('does not create a cache if the channel was not loaded', () => {
      expect(updateNewestPage(undefined, (items) => items)).toBeUndefined();
    });

    it('flattens pages from newest to oldest', () => {
      expect(flattenPages(cache).map((m) => m.id)).toEqual(['m3', 'm1']);
    });
  });
});
