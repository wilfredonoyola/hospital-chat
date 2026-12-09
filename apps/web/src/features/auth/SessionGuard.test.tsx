import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { useSession } from '@/lib/session-store';
import { SessionGuard } from './SessionGuard';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
const logout = vi.fn<() => void>();
vi.mock('@/lib/logout', () => ({ logout: () => logout() }));

function renderGuarded(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionGuard>
        <p>protected content</p>
      </SessionGuard>
    </QueryClientProvider>,
  );
}

function signIn(expiresIn = 1800) {
  useSession.getState().signIn({
    accessToken: 'jwt',
    tokenType: 'Bearer',
    expiresIn,
    user: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
  });
}

describe('SessionGuard', () => {
  beforeEach(() => {
    replace.mockReset();
    logout.mockReset();
    useSession.getState().signOut();
  });

  it('with a valid session it shows the content', () => {
    signIn();
    renderGuarded();

    expect(screen.getByText('protected content')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('without a session it shows nothing and redirects to login', () => {
    renderGuarded();

    expect(screen.queryByText('protected content')).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('with an expired session it signs out, clears the data cache and redirects to login', () => {
    signIn(-1);
    const queryClient = new QueryClient();
    queryClient.setQueryData(['profile'], { fullName: 'Ana Martínez' });

    renderGuarded(queryClient);

    expect(useSession.getState().token).toBeNull();
    expect(queryClient.getQueryData(['profile'])).toBeUndefined();
    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('if the session ends while on screen (logout, 401), it leaves the content', () => {
    signIn();
    const { rerender } = renderGuarded();

    useSession.getState().signOut();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <SessionGuard>
          <p>protected content</p>
        </SessionGuard>
      </QueryClientProvider>,
    );

    expect(screen.queryByText('protected content')).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('signs out after the inactivity period', () => {
    vi.useFakeTimers();
    signIn();
    renderGuarded();

    vi.advanceTimersByTime(10 * 60_000);

    expect(logout).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
