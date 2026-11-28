'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import { submitBusinessRegistration, type RegistrationState } from './actions';

const initialState: RegistrationState = { status: 'idle', message: '' };
const fields = [
  { name: 'business_name', label: 'اسم النشاط التجاري', type: 'text', required: true, autoComplete: 'organization' },
  { name: 'full_name', label: 'اسم المسؤول', type: 'text', required: true, autoComplete: 'name' },
  { name: 'email', label: 'البريد الإلكتروني', type: 'email', required: true, autoComplete: 'email' },
  { name: 'phone', label: 'رقم الهاتف', type: 'tel', required: true, autoComplete: 'tel' },
  { name: 'city', label: 'المدينة والمحافظة', type: 'text', required: false, autoComplete: 'address-level2' },
];

export function RegistrationForm() {
  const [state, action, pending] = useActionState(submitBusinessRegistration, initialState);

  return <form action={action} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => <label key={field.name} className="grid gap-2 text-sm font-medium">{field.label}{field.required && <span className="sr-only">مطلوب</span>}<input name={field.name} required={field.required} type={field.type} autoComplete={field.autoComplete} maxLength={field.name === 'business_name' ? 160 : 120} className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none transition placeholder:text-stone-400 focus:border-[#c6a81d]"/></label>)}
    </div>
    <label className="mt-4 grid gap-2 text-sm font-medium">نوع النشاط التجاري<select name="business_type" required defaultValue="" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm text-stone-700"><option value="" disabled>اختر نوع النشاط</option><option value="wholesale">تاجر جملة</option><option value="wholesale_wholesaler">تاجر جملة جملة</option><option value="distributor">موزع</option><option value="shop">محل تجاري</option></select></label>
    <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium">كلمة المرور<input name="password" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none focus:border-[#c6a81d]"/><span className="text-xs font-normal text-stone-500">10 أحرف على الأقل</span></label><label className="grid gap-2 text-sm font-medium">تأكيد كلمة المرور<input name="confirm_password" required type="password" minLength={10} maxLength={72} autoComplete="new-password" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 text-sm outline-none focus:border-[#c6a81d]"/></label></div>
    <label className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">اترك هذا الحقل فارغًا<input name="website" tabIndex={-1} autoComplete="off"/></label>
    <label className="mt-5 flex items-start gap-2 text-xs leading-5 text-stone-500"><input name="consent" type="checkbox" required className="mt-1 accent-[#b49619]"/> أوافق على <Link href="/wholesale-policy" className="text-[#8b7010] underline">سياسة البيع بالجملة</Link> ومعالجة البيانات لغرض مراجعة الحساب.</label>
    <button type="submit" disabled={pending} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold text-stone-900 transition hover:bg-[#f1d65b] disabled:cursor-wait disabled:opacity-70">{pending && <LoaderCircle className="h-4 w-4 animate-spin"/>}{pending ? 'جارٍ إرسال رابط التأكيد...' : 'إنشاء الحساب وإرسال طلب الاعتماد'}</button>
    {state.message && <p role="status" aria-live="polite" className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-xs leading-5 ${state.status === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}>{state.status === 'error' ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0"/> : <CircleCheck className="mt-0.5 h-4 w-4 shrink-0"/>}{state.message}</p>}
    <p className="mt-3 text-xs leading-5 text-stone-500">يتطلب التسجيل تأكيد البريد الإلكتروني. لن يتم اعتماد الحساب أو إتاحة الأسعار تلقائيًا.</p>
  </form>;
}
