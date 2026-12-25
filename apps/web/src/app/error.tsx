'use client';

import { useEffect } from 'react';
import { reportError } from '@/services/insights';

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    reportError('render_error', error);
  }, [error]);
  return (
    <main className="mx-auto max-w-md px-5 py-20 text-white">
      <h1 className="mb-5 text-xl font-bold">This screen couldn’t load</h1>
      <button onClick={reset} className="rounded-full bg-brand-green px-5 py-3 font-bold text-black">
        Try again
      </button>
      <a href="/" className="ms-5 underline">
        Go home
      </a>
    </main>
  );
}
