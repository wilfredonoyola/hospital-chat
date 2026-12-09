import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSession } from '@/lib/session-store';
import { LoginForm } from './LoginForm';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status < 400,
      status,
      json: () => Promise.resolve(body),
    }),
  );
}

async function fillAndSubmit(code: string, pin: string) {
  await userEvent.type(screen.getByLabelText('Code'), code);
  await userEvent.type(screen.getByLabelText('PIN'), pin);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginForm', () => {
  beforeEach(() => {
    useSession.getState().signOut();
    replace.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('signs in, stores the session and goes to the chat', async () => {
    respond(200, {
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 1800,
      user: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
    });
    render(<LoginForm />);

    await fillAndSubmit('enf001', '2580');

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3001/auth/staff/login',
      expect.objectContaining({ body: JSON.stringify({ staffCode: 'ENF001', pin: '2580' }) }),
    );
    expect(useSession.getState().token).toBe('jwt');
    expect(replace).toHaveBeenCalledWith('/chat');
  });

  it('with wrong credentials it does not reveal whether the code or the PIN failed', async () => {
    respond(401, { statusCode: 401, message: 'Invalid credentials' });
    render(<LoginForm />);

    await fillAndSubmit('ENF001', '9999');

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect code or PIN.');
    expect(screen.getByLabelText('PIN')).toHaveValue('');
    expect(useSession.getState().token).toBeNull();
  });

  it('explains the rate limit instead of a generic error', async () => {
    respond(429, { statusCode: 429, message: 'ThrottlerException: Too Many Requests' });
    render(<LoginForm />);

    await fillAndSubmit('ENF001', '2580');

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });

  it('does not call the API if the PIN is not 4 to 6 digits', async () => {
    respond(200, {});
    render(<LoginForm />);

    await fillAndSubmit('ENF001', '12');

    expect(screen.getByRole('alert')).toHaveTextContent('4 to 6 digit PIN');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('the PIN field only accepts digits', async () => {
    render(<LoginForm />);

    await userEvent.type(screen.getByLabelText('PIN'), '12ab34');

    expect(screen.getByLabelText('PIN')).toHaveValue('1234');
  });
});
