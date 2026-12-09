import { render, screen } from '@testing-library/react';
import type { ChatMessage } from '@/features/chat/messages-cache';
import { MessageItem } from './MessageItem';

const base: ChatMessage = {
  id: 'm1',
  departmentId: 'emergency',
  body: 'Bed 4 ready',
  priority: 'NORMAL',
  createdAt: '2026-11-12T08:00:00.000Z',
  author: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
};

describe('MessageItem', () => {
  it('shows author, role and text', () => {
    render(<MessageItem message={base} />);

    expect(screen.getByText('Ana Martínez')).toBeInTheDocument();
    expect(screen.getByText('Staff')).toBeInTheDocument();
    expect(screen.getByText('Bed 4 ready')).toBeInTheDocument();
    expect(screen.queryByText('Urgent')).not.toBeInTheDocument();
  });

  it('makes an urgent message obvious at a glance and to screen readers', () => {
    render(
      <MessageItem
        message={{
          ...base,
          priority: 'URGENT',
          author: { ...base.author, fullName: 'Carla Rivas', role: 'SUPERVISOR' },
        }}
      />,
    );

    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByLabelText('Urgent message from Carla Rivas')).toHaveClass('message--urgent');
  });

  it('marks an optimistic message as "Sending…"', () => {
    render(<MessageItem message={{ ...base, pending: true }} />);

    expect(screen.getByText('Sending…')).toBeInTheDocument();
  });

  it('renders a message HTML as text, without executing it', () => {
    const { container } = render(
      <MessageItem message={{ ...base, body: '<img src=x onerror="alert(1)">' }} />,
    );

    expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});
