import Link from 'next/link';
import { UserRoundPlus } from 'lucide-react';
import { PageFrame } from '@/components/site';
import { GoogleAuthButton } from '@/components/google-auth-button';
import { RegistrationForm } from './registration-form';

export const instant = false;

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <PageFrame title="إنشاء حساب جديد" description="أنشئ حسابك وابدأ استخدام DREAM مباشرة.">
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_310px]">
      <div>
        {error === 'oauth' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر تسجيل الدخول باستخدام Google أو أُلغيت العملية. حاول مرة أخرى أو استخدم البريد الإلكتروني.</p>}
        {error === 'confirmation' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-800">تعذر تأكيد البريد الإلكتروني. قد يكون الرابط منتهي الصلاحية؛ اطلب رسالة جديدة ثم حاول مرة أخرى.</p>}
        <div className="mb-4 rounded-2xl border border-stone-200 bg-white p-5">
          <GoogleAuthButton next="/account"/>
          <p className="mt-2 text-center text-xs text-stone-500">سجّل الدخول أو أنشئ حسابًا جديدًا باستخدام Google.</p>
        </div>
        <div className="mb-3 flex items-center gap-3 text-xs text-stone-400"><span className="h-px flex-1 bg-stone-200"/>أو أنشئ حسابًا بالبريد الإلكتروني<span className="h-px flex-1 bg-stone-200"/></div>
        <RegistrationForm/>
        <p className="mt-4 text-center text-sm text-stone-500">لديك حساب؟ <Link className="text-[#8b7010] underline" href="/account">سجّل الدخول</Link></p>
      </div>
      <aside className="h-fit rounded-2xl bg-[#17160f] p-5 text-white">
        <UserRoundPlus className="h-6 w-6 text-[#e8c638]"/>
        <h2 className="mt-4 font-semibold">دخول مباشر وآمن</h2>
        <p className="mt-2 text-sm leading-6 text-stone-300">يُنشأ حسابك بعد التسجيل، وتُحفظ بيانات الدخول بأمان عبر Supabase. لا تحتاج إلى موافقة إدارية للبدء.</p>
        <p className="mt-4 border-t border-white/10 pt-4 text-xs leading-5 text-stone-400">يمكنك إضافة بيانات النشاط والتوصيل لاحقًا عند إتمام أول طلب.</p>
      </aside>
    </div>
  </PageFrame>;
}
