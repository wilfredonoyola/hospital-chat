'use client';

import type { Role } from '@hospital-chat/shared';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { flattenPages } from './messages-cache';
import { useMessages, useSendMessage } from './queries';

interface ChannelProps {
  departmentId: string;
  name: string;
  role: Role;
  /** If the socket could not join the department, new messages will not arrive on their own. */
  realtimeError: string | null;
}

export function Channel({ departmentId, name, role, realtimeError }: ChannelProps) {
  const messages = useMessages(departmentId);
  const send = useSendMessage(departmentId);

  return (
    <section className="channel" aria-label={`${name} channel`}>
      <header className="channel__header">
        <h2>
          <span className="channel__hash" aria-hidden="true">
            #
          </span>
          {name}
        </h2>
        <p className="channel__subtitle">Department channel · visible only to assigned staff</p>
        {realtimeError && (
          <p role="status" className="channel__warning">
            No real-time updates in this department ({realtimeError}). Reload the page to see new
            messages.
          </p>
        )}
      </header>
      <div className="channel__body">
        {messages.isPending && <p className="empty">Loading messages…</p>}
        {messages.isError && (
          <p role="alert" className="empty">
            Could not load messages. {messages.error.message}
          </p>
        )}
        {messages.data && (
          <MessageList
            messages={flattenPages(messages.data)}
            hasOlder={messages.hasNextPage}
            loadingOlder={messages.isFetchingNextPage}
            onLoadOlder={() => void messages.fetchNextPage()}
          />
        )}
      </div>
      <Composer departmentId={departmentId} role={role} onSend={send.mutateAsync} />
    </section>
  );
}
