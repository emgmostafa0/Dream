import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { LoginForm } from './login-form';
import { LogoutButton } from './logout-button';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import Image from 'next/image';

export const instant = false;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ next?: string; confirmed?: string; error?: string }> }) {
  const params = await searchParams;
  const next = params.next?.startsWith('/') && !params.next.startsWith('//') && !params.next.includes('\\') ? params.next : '/account';
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="حساب التاجر" description="سجل الدخول لمتابعة طلباتك التجارية."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase في بيئة التطبيق." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="دخول حساب التاجر" description="تابع طلبات الشراء والمدفوعات من حسابك التجاري."><div className="mx-auto max-w-md"><LoginForm next={next} /><p className="mt-4 text-center text-sm text-stone-500">جديد على DREAM؟ <Link className="text-[#8b7010] underline" href="/register">اطلب اعتماد حسابك</Link></p></div></PageFrame>;
  const [{ data: profile, error: profileError }, { data: business, error: businessError }] = await Promise.all([
    supabase.from('profiles').select('full_name,phone,role').eq('id', user.id).maybeSingle(),
    supabase.from('business_accounts').select('id,business_name,business_type,status,city').eq('profile_id', user.id).maybeSingle(),
  ]);
  if (profileError || businessError) return <PageFrame title="حسابي" description="بيانات الحساب التجاري."><EmptyState title="تعذر تحميل الحساب" detail="تحقق من صلاحيات قراءة profiles وbusiness_accounts." /></PageFrame>;
  const avatarValue = user.user_metadata?.picture ?? user.user_metadata?.avatar_url;
  let avatarUrl: string | null = null;
  if (typeof avatarValue === 'string') { try { const candidate = new URL(avatarValue); if (candidate.protocol === 'https:' && candidate.hostname.endsWith('googleusercontent.com')) avatarUrl = candidate.toString(); } catch { /* Ignore invalid provider metadata URLs. */ } }
  if (profile?.role === 'super_admin' && next === '/account') redirect('/admin');
  if (next !== '/account') redirect(next);
  return <PageFrame title="حساب التاجر" description="بيانات حسابك الفعلية في DREAM.">
    {params.error === 'oauth' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر تسجيل الدخول باستخدام Google أو أُلغيت العملية. يمكنك إعادة المحاولة أو استخدام البريد وكلمة المرور.</p>}
    {params.error === 'profile' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تم تسجيل الدخول لكن تعذر إنشاء ملف الحساب. تواصل مع الدعم.</p>}
    {params.confirmed && <p className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم تأكيد البريد الإلكتروني.</p>}
    <div className="grid gap-4 md:grid-cols-2"><section className="rounded-2xl border border-stone-200 bg-white p-5"><div className="flex items-center gap-3">{avatarUrl && <Image src={avatarUrl} alt="صورة الحساب" width={48} height={48} unoptimized className="h-12 w-12 rounded-full object-cover"/>}<h2 className="font-semibold">بيانات المستخدم</h2></div><dl className="mt-4 grid gap-3 text-sm"><div><dt className="text-stone-500">الاسم</dt><dd>{profile?.full_name ?? String(user.user_metadata?.name ?? user.email)}</dd></div><div><dt className="text-stone-500">البريد</dt><dd dir="ltr" className="text-right">{user.email}</dd></div><div><dt className="text-stone-500">الدور</dt><dd>{profile?.role ?? 'customer'}</dd></div></dl></section>
      <section className="rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">النشاط التجاري</h2>{business ? <dl className="mt-4 grid gap-3 text-sm"><div><dt className="text-stone-500">المنشأة</dt><dd>{business.business_name}</dd></div><div><dt className="text-stone-500">المدينة</dt><dd>{business.city || '—'}</dd></div><div><dt className="text-stone-500">حالة الاعتماد</dt><dd>{business.status}</dd></div></dl> : <p className="mt-3 text-sm text-stone-500">لا يوجد طلب نشاط مرتبط بهذا الحساب.</p>}<Link href="/orders" className="mt-5 inline-block text-sm text-[#8b7010]">متابعة طلباتي ←</Link></section></div>
    <LogoutButton />
  </PageFrame>;
}
