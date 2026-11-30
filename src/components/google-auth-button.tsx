'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export function GoogleAuthButton({ next = '/account' }: { next?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const safeNext = next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/account';
  async function start() {
    setBusy(true); setError('');
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error('الاتصال بخدمة تسجيل الدخول غير متاح.');
      const redirectTo = new URL('/auth/callback', window.location.origin);
      redirectTo.searchParams.set('next', safeNext);
      const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo.toString(), queryParams: { prompt: 'select_account' } } });
      if (authError) throw authError;
    } catch (cause) {
      setError(cause instanceof Error && cause.message === 'الاتصال بخدمة تسجيل الدخول غير متاح.'
        ? cause.message
        : 'تعذر بدء تسجيل الدخول باستخدام Google. تحقق من الإعدادات وحاول مرة أخرى.');
      setBusy(false);
    }
  }
  return <div className="grid gap-2"><button type="button" onClick={() => void start()} disabled={busy} className="flex w-full items-center justify-center gap-3 rounded-full border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"><svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.27 5.48-4.77 7.18l7.73 6C44.41 38.05 46.98 31.97 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.2a23.95 23.95 0 0 0 0 21.58l7.98-6.2Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.44-4.87 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.2C6.51 42.62 14.62 48 24 48Z"/></svg>{busy ? 'جارٍ التحويل إلى Google…' : 'المتابعة باستخدام Google'}</button>{error && <p role="alert" className="text-center text-xs text-rose-700">{error}</p>}</div>;
}
