import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { updateOwnProfile } from '../actions';

export const instant = false;
export default async function AccountProfilePage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const feedback = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الملف الشخصي" description="بياناتك الأساسية."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/profile');
  const { data: profile, error } = await supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle();
  if (error || !profile) return <PageFrame title="الملف الشخصي" description="بياناتك الأساسية."><EmptyState title="تعذر تحميل الملف الشخصي" detail="تحقق من صلاحيات قراءة profiles." /></PageFrame>;
  return <PageFrame title="الملف الشخصي" description="عدّل اسمك ورقم التواصل المرتبطين بحسابك.">{feedback.saved && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ بيانات الملف الشخصي.</p>}{feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'validation' ? 'راجع الاسم ورقم الهاتف.' : 'تعذر حفظ بيانات الملف الشخصي.'}</p>}<form action={updateOwnProfile} className="grid max-w-xl gap-4 rounded-2xl border border-stone-200 bg-white p-6"><label className="grid gap-2 text-sm">الاسم الكامل<input required minLength={2} maxLength={120} name="full_name" defaultValue={profile.full_name} className="rounded-xl border border-stone-200 px-3 py-3" /></label><label className="grid gap-2 text-sm">رقم التواصل<input maxLength={24} name="phone" defaultValue={profile.phone ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /></label><p className="text-xs text-stone-500">البريد الإلكتروني: <span dir="ltr">{user.email}</span> (يدار من خدمة تسجيل الدخول)</p><button className="justify-self-start rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ التغييرات</button></form></PageFrame>;
}
