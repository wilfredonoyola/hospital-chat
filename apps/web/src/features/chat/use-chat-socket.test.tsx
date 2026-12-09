import type { MessageView } from '@hospital-chat/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useSession } from '@/lib/session-store';
import type { ChannelCache } from './messages-cache';
import { queryKeys } from './queries';
import { useChatSocket } from './use-chat-socket';

/** Fake socket: records handlers and lets tests fire server events. */
class FakeSocket {
  connected = false;
  private handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  emitWithAck = vi.fn().mockResolvedValue({ ok: true });
  disconnect = vi.fn();

  on(event: string, handler: (...args: unknown[]) => void) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
    return this;
  }

  serverEmits(event: string, ...args: unknown[]) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    this.handlers.get(event)?.forEach((handler) => handler(...args));
  }
}

let socket: FakeSocket;
vi.mock('socket.io-client', () => ({ io: vi.fn(() => socket) }));

function message(id: string, departmentId = 'emergency'): MessageView {
  return {
    id,
    departmentId,
    body: `message ${id}`,
    priority: 'NORMAL',
    createdAt: '2026-11-12T08:00:00.000Z',
    author: { id: 'carla', fullName: 'Carla Rivas', role: 'SUPERVISOR' },
  };
}

describe('useChatSocket', () => {
  let queryClient: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    socket = new FakeSocket();
    queryClient = new QueryClient();
    useSession.getState().signIn({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 1800,
      user: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
    });
  });

  it('on connect it goes online and joins the active department room', async () => {
    const { result } = renderHook(() => useChatSocket('emergency'), { wrapper });
    expect(result.current.status).toBe('connecting');

    act(() => socket.serverEmits('connect'));

    expect(result.current.status).toBe('online');
    expect(socket.emitWithAck).toHaveBeenCalledWith('department:join', {
      departmentId: 'emergency',
    });
    await waitFor(() => expect(result.current.joinError).toBeNull());
  });

  it('a new message enters the department cache without duplication', () => {
    queryClient.setQueryData<ChannelCache>(queryKeys.messages('emergency'), {
      pages: [{ items: [], nextCursor: 'older-cursor' }],
      pageParams: [null],
    });
    renderHook(() => useChatSocket('emergency'), { wrapper });

    act(() => {
      socket.serverEmits('message:new', message('m1'));
      socket.serverEmits('message:new', message('m1'));
    });

    expect(queryClient.getQueryData(queryKeys.messages('emergency'))).toEqual({
      pages: [{ items: [message('m1')], nextCursor: 'older-cursor' }],
      pageParams: [null],
    });
  });

  it('does not create a partial cache for a channel that has not loaded yet', () => {
    renderHook(() => useChatSocket('emergency'), { wrapper });

    act(() => socket.serverEmits('message:new', message('m1', 'icu')));

    expect(queryClient.getQueryData(queryKeys.messages('icu'))).toBeUndefined();
  });

  it('on reconnect it re-reads messages over HTTP, but not on the first connection', () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useChatSocket('emergency'), { wrapper });

    act(() => socket.serverEmits('connect'));
    expect(invalidate).not.toHaveBeenCalled();

    act(() => socket.serverEmits('disconnect'));
    expect(result.current.status).toBe('offline');

    act(() => socket.serverEmits('connect'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['messages'] });
  });

  it('warns if it could not join the room', async () => {
    socket.emitWithAck.mockResolvedValue({
      ok: false,
      message: 'You do not have access to this department',
    });
    const { result } = renderHook(() => useChatSocket('emergency'), { wrapper });

    act(() => socket.serverEmits('connect'));

    await waitFor(() =>
      expect(result.current.joinError).toBe('You do not have access to this department'),
    );
  });

  it('when switching departments it leaves the previous room and joins the new one', () => {
    const { rerender } = renderHook(({ id }) => useChatSocket(id), {
      wrapper,
      initialProps: { id: 'emergency' },
    });
    act(() => socket.serverEmits('connect'));
    socket.emitWithAck.mockClear();

    rerender({ id: 'icu' });

    expect(socket.emitWithAck).toHaveBeenNthCalledWith(1, 'department:leave', {
      departmentId: 'emergency',
    });
    expect(socket.emitWithAck).toHaveBeenNthCalledWith(2, 'department:join', {
      departmentId: 'icu',
    });
  });

  it('if the server invalidates the session, the local session is closed', () => {
    renderHook(() => useChatSocket('emergency'), { wrapper });

    act(() => socket.serverEmits('session:invalid', 'The session is no longer valid'));

    expect(useSession.getState().token).toBeNull();
  });

  it('closes the socket on unmount', () => {
    const { unmount } = renderHook(() => useChatSocket('emergency'), { wrapper });

    unmount();

    expect(socket.disconnect).toHaveBeenCalled();
  });
});
