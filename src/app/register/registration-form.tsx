'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import { submitBusinessRegistration, type RegistrationState } from './actions';

const initialState: RegistrationState = { status: 'idle', message: '' };

export function RegistrationForm() {
  const [state, action, pending] = useActionState(submitBusinessRegistration, initialState);

  return <form action={action} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
    <div className="grid gap-4">
      <label className="grid gap-2 text-sm font-medium">الاسم<input name="full_name" required type="text" autoComplete="name" minLength={2} maxLength={120} className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none transition focus:border-[#c6a81d]"/></label>
      <label className="grid gap-2 text-sm font-medium">البريد الإلكتروني<input name="email" required type="email" autoComplete="email" maxLength={254} className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none transition focus:border-[#c6a81d]"/></label>
      <label className="grid gap-2 text-sm font-medium">كلمة المرور<input name="password" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none focus:border-[#c6a81d]"/><span className="text-xs font-normal text-stone-500">10 أحرف على الأقل، مع حرف كبير وصغير ورقم.</span></label>
      <label className="grid gap-2 text-sm font-medium">تأكيد كلمة المرور<input name="confirm_password" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none focus:border-[#c6a81d]"/></label>
    </div>
    <label className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">اترك هذا الحقل فارغًا<input name="website" tabIndex={-1} autoComplete="off"/></label>
    <label className="mt-5 flex items-start gap-2 text-xs leading-5 text-stone-500"><input name="consent" type="checkbox" required className="mt-1 accent-[#b49619]"/> أوافق على <Link href="/privacy" className="text-[#8b7010] underline">سياسة الخصوصية</Link> و<Link href="/terms" className="text-[#8b7010] underline">الشروط والأحكام</Link>.</label>
    <button type="submit" disabled={pending} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold text-stone-900 transition hover:bg-[#f1d65b] disabled:cursor-wait disabled:opacity-70">{pending && <LoaderCircle className="h-4 w-4 animate-spin"/>}{pending ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب جديد'}</button>
    {state.message && <p role={state.status === 'error' ? 'alert' : 'status'} aria-live="polite" className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-xs leading-5 ${state.status === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}>{state.status === 'error' ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0"/> : <CircleCheck className="mt-0.5 h-4 w-4 shrink-0"/>}{state.message}</p>}
  </form>;
}
