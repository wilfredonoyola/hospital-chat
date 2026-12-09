'use client';

import type { LoginResponse } from '@hospital-chat/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiFetch, HttpError } from '@/lib/api';
import { useSession } from '@/lib/session-store';

/** User-facing messages. A 401 does not reveal whether the code or the PIN was wrong (threat A2). */
function loginErrorMessage(error: unknown): string {
  if (error instanceof HttpError) {
    if (error.status === 401) return 'Incorrect code or PIN.';
    if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
  }
  return 'Could not connect. Check your connection and try again.';
}

export function LoginForm() {
  const router = useRouter();
  const signIn = useSession((state) => state.signIn);
  const [staffCode, setStaffCode] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pinValid = /^\d{4,6}$/.test(pin);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!staffCode.trim() || !pinValid) {
      setError('Enter your code and a 4 to 6 digit PIN.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const login = await apiFetch<LoginResponse>('/auth/staff/login', {
        method: 'POST',
        body: JSON.stringify({ staffCode: staffCode.trim(), pin }),
      });
      signIn(login);
      router.replace('/chat');
    } catch (loginError) {
      setError(loginErrorMessage(loginError));
      setPin('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login" onSubmit={(event) => void onSubmit(event)} noValidate>
      <h1>Hospital Chat</h1>
      <p className="login__hint">Sign in with your badge code and PIN.</p>

      <label>
        Code
        <input
          name="staffCode"
          autoComplete="username"
          autoCapitalize="characters"
          value={staffCode}
          onChange={(event) => setStaffCode(event.target.value.toUpperCase())}
          required
        />
      </label>

      <label>
        PIN
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={6}
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
          required
        />
      </label>

      {error && <p role="alert">{error}</p>}

      <button type="submit" disabled={submitting}>
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
