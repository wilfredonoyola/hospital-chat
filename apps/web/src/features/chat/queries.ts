'use client';

import type {
  MessagePage,
  MessageView,
  SendMessageRequest,
  UserProfile,
} from '@hospital-chat/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import {
  addMessage,
  confirmMessage,
  removeMessage,
  updateNewestPage,
  type ChannelCache,
  type ChatMessage,
  type ChatPage,
} from './messages-cache';
import { useSession } from '@/lib/session-store';

export const queryKeys = {
  profile: ['profile'] as const,
  messages: (departmentId: string) => ['messages', departmentId] as const,
};

export function useProfile() {
  const token = useSession((state) => state.token);
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => apiFetch<UserProfile>('/auth/me'),
    enabled: !!token,
  });
}

/**
 * Cursor-paginated channel: the first page holds the newest messages and
 * fetchNextPage loads older ones (`before`). See docs/performance/.
 */
export function useMessages(departmentId: string) {
  return useInfiniteQuery<
    ChatPage,
    Error,
    ChannelCache,
    ReturnType<typeof queryKeys.messages>,
    string | null
  >({
    queryKey: queryKeys.messages(departmentId),
    queryFn: ({ pageParam }) =>
      apiFetch<MessagePage>(
        `/departments/${departmentId}/messages?limit=50${pageParam ? `&before=${pageParam}` : ''}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

/**
 * Send with an optimistic update: the message appears instantly as
 * "sending" and is replaced by the confirmed one. If it fails, it is removed
 * and the component restores the text so it is not lost.
 */
export function useSendMessage(departmentId: string) {
  const queryClient = useQueryClient();
  const user = useSession((state) => state.user);
  const key = queryKeys.messages(departmentId);

  return useMutation({
    mutationFn: (request: SendMessageRequest) =>
      apiFetch<MessageView>(`/departments/${departmentId}/messages`, {
        method: 'POST',
        body: JSON.stringify(request),
      }),
    onMutate: async (request) => {
      // Cancel in-flight reads so they do not overwrite the optimistic message.
      await queryClient.cancelQueries({ queryKey: key });
      const tempId = `temp-${crypto.randomUUID()}`;
      const optimistic: ChatMessage = {
        id: tempId,
        departmentId,
        body: request.body.trim(),
        priority: request.priority ?? 'NORMAL',
        createdAt: new Date().toISOString(),
        author: { id: user?.id ?? '', fullName: user?.fullName ?? '', role: user?.role ?? 'STAFF' },
        pending: true,
      };
      queryClient.setQueryData<ChannelCache>(key, (old) =>
        updateNewestPage(old, (items) => addMessage(items, optimistic)),
      );
      return { tempId };
    },
    onSuccess: (confirmed, _request, context) => {
      queryClient.setQueryData<ChannelCache>(key, (old) =>
        updateNewestPage(old, (items) => confirmMessage(items, context.tempId, confirmed)),
      );
    },
    onError: (_error, _request, context) => {
      if (context) {
        queryClient.setQueryData<ChannelCache>(key, (old) =>
          updateNewestPage(old, (items) => removeMessage(items, context.tempId)),
        );
      }
    },
  });
}
