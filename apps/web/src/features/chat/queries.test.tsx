import type { MessageView } from '@hospital-chat/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useSession } from '@/lib/session-store';
import type { ChannelCache } from './messages-cache';
import { queryKeys, useSendMessage } from './queries';

const apiFetch = vi.fn();
vi.mock('@/lib/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) as unknown }));

const existing: MessageView = {
  id: 'm1',
  departmentId: 'emergency',
  body: 'older',
  priority: 'NORMAL',
  createdAt: '2026-11-12T08:00:00.000Z',
  author: { id: 'carla', fullName: 'Carla Rivas', role: 'SUPERVISOR' },
};

describe('useSendMessage (optimistic send)', () => {
  let queryClient: QueryClient;
  const key = queryKeys.messages('emergency');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const newestItems = () => queryClient.getQueryData<ChannelCache>(key)?.pages[0].items ?? [];

  beforeEach(() => {
    apiFetch.mockReset();
    queryClient = new QueryClient();
    queryClient.setQueryData<ChannelCache>(key, {
      pages: [{ items: [existing], nextCursor: null }],
      pageParams: [null],
    });
    useSession.getState().signIn({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 1800,
      user: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
    });
  });

  it('shows the message instantly as pending and replaces it with the confirmed one', async () => {
    let resolve: (value: MessageView) => void = () => undefined;
    apiFetch.mockReturnValue(new Promise<MessageView>((r) => (resolve = r)));
    const { result } = renderHook(() => useSendMessage('emergency'), { wrapper });

    act(() => result.current.mutate({ body: '  Bed 4 ready  ' }));

    await waitFor(() => expect(newestItems()).toHaveLength(2));
    expect(newestItems()[0]).toMatchObject({
      body: 'Bed 4 ready',
      pending: true,
      author: { id: 'ana', fullName: 'Ana Martínez' },
    });

    const confirmed = {
      ...existing,
      id: 'm2',
      body: 'Bed 4 ready',
      createdAt: '2026-11-12T08:01:00.000Z',
    };
    await act(() => {
      resolve(confirmed);
      return Promise.resolve();
    });

    await waitFor(() => expect(newestItems().map((m) => m.id)).toEqual(['m2', 'm1']));
    expect(newestItems()[0].pending).toBeUndefined();
  });

  it('if sending fails, it removes the optimistic message and leaves the channel as it was', async () => {
    apiFetch.mockRejectedValue(new Error('You do not have access to this department'));
    const { result } = renderHook(() => useSendMessage('emergency'), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({ body: 'hello' })).rejects.toThrow(
        'You do not have access to this department',
      );
    });

    expect(newestItems()).toEqual([existing]);
  });

  it('sends to the department endpoint with the body as-is (the server trims and validates)', async () => {
    apiFetch.mockResolvedValue({ ...existing, id: 'm2' });
    const { result } = renderHook(() => useSendMessage('emergency'), { wrapper });

    await act(() => result.current.mutateAsync({ body: 'hello', priority: 'NORMAL' }));

    expect(apiFetch).toHaveBeenCalledWith('/departments/emergency/messages', {
      method: 'POST',
      body: JSON.stringify({ body: 'hello', priority: 'NORMAL' }),
    });
  });
});
