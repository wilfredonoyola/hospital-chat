'use client';

/**
 * Error boundary for the /chat route (App Router convention): a render error
 * does not leave a blank screen, and the user can retry without losing the
 * session.
 */
export default function ChatError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="login-page">
      <div className="login" role="alert">
        <h1>Something went wrong</h1>
        <p className="login__hint">The chat had a problem rendering. Your session is still open.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
