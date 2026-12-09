'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { isSessionValid, useSession } from '@/lib/session-store';
import { LoginForm } from './LoginForm';

export function LoginScreen() {
  const router = useRouter();
  const valid = useSession(isSessionValid);

  useEffect(() => {
    if (valid) {
      router.replace('/chat');
    }
  }, [valid, router]);

  return (
    <main className="login-page">
      <section className="login-hero" aria-hidden="true">
        <div className="login-hero__content">
          <span className="brand__logo brand__logo--large">+</span>
          <h2>Clinical communication, in real time.</h2>
          <ul>
            <li>One channel per department: Emergency, ICU, Pharmacy…</li>
            <li>Urgent messages nobody misses.</li>
            <li>Sign in with your code and PIN from any station.</li>
          </ul>
        </div>
      </section>
      <section className="login-panel">
        <LoginForm />
      </section>
    </main>
  );
}
