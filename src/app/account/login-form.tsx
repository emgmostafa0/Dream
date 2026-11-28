'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { GoogleAuthButton } from '@/components/google-auth-button';

export function LoginForm({ next }: { next: string }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const { signIn } = useAuth();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage('');
    const form = new FormData(event.currentTarget);
    let result: Awaited<ReturnType<typeof signIn>>;
    try {
      result = await signIn(String(form.get('email') ?? '').trim(), String(form.get('password') ?? ''));
    } catch {
      setMessage('تعذر الاتصال بخدمة تسجيل الدخول. تحقق من اتصال الإنترنت وحاول مجدداً.');
      setBusy(false);
      return;
    }
    const { error, role } = result;
    if (error) { setMessage('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور أو أكمل تأكيد البريد.'); setBusy(false); return; }
    const safeNext = next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/account';
    router.replace(role === 'super_admin' || role === 'owner' || role === 'admin' ? '/admin' : safeNext);
    router.refresh();
  }
  return <div className="grid gap-3"><GoogleAuthButton next={next}/><div className="flex items-center gap-3 text-xs text-stone-400"><span className="h-px flex-1 bg-stone-200"/>أو بالبريد الإلكتروني<span className="h-px flex-1 bg-stone-200"/></div><form onSubmit={submit} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5">
    <label className="grid gap-2 text-sm">البريد الإلكتروني<input required name="email" type="email" autoComplete="email" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3" /></label>
    <label className="grid gap-2 text-sm">كلمة المرور<div className="flex"><input required name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="min-w-0 flex-1 rounded-r-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="rounded-l-xl border border-r-0 border-stone-200 px-3 text-xs">{showPassword ? 'إخفاء' : 'إظهار'}</button></div></label>
    <Link href="/forgot-password" className="text-xs text-[#8b7010] underline">نسيت كلمة المرور؟</Link>
    <button disabled={busy} className="rounded-full bg-[#e8c638] py-3 text-sm font-semibold text-stone-900 disabled:opacity-60">{busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}</button>
    {message && <p role="status" className="text-sm text-rose-700">{message}</p>}
  </form></div>;
}
