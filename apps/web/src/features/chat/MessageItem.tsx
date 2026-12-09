import type { ChatMessage } from '@/features/chat/messages-cache';
import { Avatar } from './Avatar';

const time = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' });

const ROLE_LABEL = { ADMIN: 'Admin', SUPERVISOR: 'Supervisor', STAFF: 'Staff' } as const;

interface MessageItemProps {
  message: ChatMessage;
  /** Your own messages are aligned to the right. */
  isMine?: boolean;
}

export function MessageItem({ message, isMine = false }: MessageItemProps) {
  const urgent = message.priority === 'URGENT';
  const classes = [
    'message',
    urgent && 'message--urgent',
    message.pending && 'message--pending',
    isMine && 'message--mine',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <li
      className={classes}
      aria-label={urgent ? `Urgent message from ${message.author.fullName}` : undefined}
    >
      {!isMine && <Avatar id={message.author.id} fullName={message.author.fullName} />}
      <div className="message__bubble">
        {urgent && (
          <div className="message__urgent-banner">
            <span aria-hidden="true">⚠</span>
            <span className="badge badge--urgent">Urgent</span>
          </div>
        )}
        <div className="message__meta">
          <span className="message__author">{isMine ? 'You' : message.author.fullName}</span>
          <span className="message__role">{ROLE_LABEL[message.author.role]}</span>
          <time dateTime={message.createdAt}>
            {message.pending ? 'Sending…' : time.format(new Date(message.createdAt))}
          </time>
        </div>
        {/* React escapes the text: a message containing HTML is displayed, not executed. */}
        <p className="message__body">{message.body}</p>
      </div>
    </li>
  );
}
