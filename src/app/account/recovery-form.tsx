'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export function RecoveryForm({ mode }: { mode: 'request' | 'reset' }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setMessage('الاتصال بـ Supabase غير مهيأ.'); setBusy(false); return; }
    const form = new FormData(event.currentTarget);
    if (mode === 'request') {
      const email = String(form.get('email') ?? '').trim();
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=%2Freset-password` });
      setMessage(error ? 'تعذر إرسال رابط الاستعادة. تحقق من إعداد البريد وحاول لاحقاً.' : 'إذا كان البريد مسجلاً، فستصلك رسالة لاستعادة كلمة المرور.');
    } else {
      const password = String(form.get('password') ?? '');
      const confirmation = String(form.get('confirmation') ?? '');
      if (password.length < 10 || password.length > 72 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || password !== confirmation) {
        setMessage('تأكد من تطابق كلمتي المرور وأن تحتوي الجديدة على 10 أحرف على الأقل، وحرف كبير وصغير ورقم.');
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setMessage('تعذر تحديث كلمة المرور. أعد فتح رابط الاستعادة ثم حاول مرة أخرى.');
      else { setMessage('تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.'); await supabase.auth.signOut(); }
    }
    setBusy(false);
  }
  return <form onSubmit={submit} className="mx-auto grid max-w-md gap-4 rounded-2xl border border-stone-200 bg-white p-6">
    {mode === 'request' ? <label className="grid gap-2 text-sm">البريد الإلكتروني<input required type="email" name="email" autoComplete="email" className="rounded-xl border border-stone-200 px-3 py-3" /></label> : <><label className="grid gap-2 text-sm">كلمة المرور الجديدة<input required minLength={10} maxLength={72} type="password" name="password" autoComplete="new-password" className="rounded-xl border border-stone-200 px-3 py-3" /><span className="text-xs text-stone-500">10 أحرف على الأقل، مع حرف كبير وصغير ورقم.</span></label><label className="grid gap-2 text-sm">تأكيد كلمة المرور<input required minLength={10} maxLength={72} type="password" name="confirmation" autoComplete="new-password" className="rounded-xl border border-stone-200 px-3 py-3" /></label></>}
    <button disabled={busy} className="rounded-full bg-[#e8c638] py-3 text-sm font-semibold disabled:opacity-60">{busy ? 'جارٍ التنفيذ…' : mode === 'request' ? 'إرسال رابط الاستعادة' : 'تحديث كلمة المرور'}</button>
    {message && <p role="status" className="text-sm text-stone-700">{message}</p>}
  </form>;
}
