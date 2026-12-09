import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useChatStore } from '@/features/chat/chat-store';
import { Composer } from './Composer';

describe('Composer', () => {
  beforeEach(() => useChatStore.getState().reset());

  it('only the supervisor sees the urgent option', () => {
    const { rerender } = render(
      <Composer departmentId="emergency" role="STAFF" onSend={vi.fn()} />,
    );
    expect(screen.queryByLabelText('Urgent')).not.toBeInTheDocument();

    rerender(<Composer departmentId="emergency" role="SUPERVISOR" onSend={vi.fn()} />);
    expect(screen.getByLabelText('Urgent')).toBeInTheDocument();
  });

  it('sends on Enter with the chosen priority and clears the field', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<Composer departmentId="emergency" role="SUPERVISOR" onSend={onSend} />);

    await userEvent.click(screen.getByLabelText('Urgent'));
    await userEvent.type(screen.getByLabelText('Message'), 'Code blue{Enter}');

    expect(onSend).toHaveBeenCalledWith({ body: 'Code blue', priority: 'URGENT' });
    expect(screen.getByLabelText('Message')).toHaveValue('');
  });

  it('does not send an empty message', async () => {
    const onSend = vi.fn();
    render(<Composer departmentId="emergency" role="STAFF" onSend={onSend} />);

    await userEvent.type(screen.getByLabelText('Message'), '   {Enter}');

    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('keeps each department draft when switching departments', async () => {
    const { rerender } = render(
      <Composer departmentId="emergency" role="STAFF" onSend={vi.fn()} />,
    );
    await userEvent.type(screen.getByLabelText('Message'), 'pending for emergency');

    rerender(<Composer departmentId="icu" role="STAFF" onSend={vi.fn()} />);
    expect(screen.getByLabelText('Message')).toHaveValue('');

    rerender(<Composer departmentId="emergency" role="STAFF" onSend={vi.fn()} />);
    expect(screen.getByLabelText('Message')).toHaveValue('pending for emergency');
  });

  it('if sending fails, it shows the error and restores the text', async () => {
    const onSend = vi
      .fn()
      .mockRejectedValue(new Error('You do not have access to this department'));
    render(<Composer departmentId="emergency" role="STAFF" onSend={onSend} />);

    await userEvent.type(screen.getByLabelText('Message'), 'hello{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have access to this department',
    );
    expect(screen.getByLabelText('Message')).toHaveValue('hello');
  });
});
