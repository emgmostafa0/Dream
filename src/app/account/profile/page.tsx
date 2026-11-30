import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Building2, CircleCheck, KeyRound, PackageSearch, UserRound } from 'lucide-react';
import { AccountNavigation } from '@/components/account-navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { formatDate, formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { updateOwnBusinessProfile, updateOwnProfile } from '../actions';

export const instant = false;

const roleLabels: Record<string, string> = {
  customer: 'تاجر',
  super_admin: 'مدير النظام',
  owner: 'مالك',
  admin: 'مدير',
  sales: 'مبيعات',
  warehouse: 'مخازن',
  finance: 'مالية',
  support: 'دعم فني',
};

const businessTypeLabels: Record<string, string> = {
  wholesale: 'تاجر جملة',
  wholesale_wholesaler: 'تاجر جملة جملة',
  distributor: 'موزع',
  shop: 'محل تجاري',
};

const orderStatusLabels: Record<string, string> = {
  new: 'جديد',
  pending_review: 'قيد المراجعة',
  confirmed: 'مؤكد',
  preparing: 'قيد التجهيز',
  ready: 'جاهز',
  shipped: 'تم الشحن',
  completed: 'مكتمل',
  cancelled: 'ملغي',
  rejected: 'مرفوض',
};

export default async function AccountProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; businessSaved?: string }>;
}) {
  const feedback = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <PageFrame title="الملف الشخصي" description="بياناتك وحسابك في DREAM."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/profile');

  const [{ data: profile, error: profileError }, { data: business, error: businessError }] = await Promise.all([
    supabase.from('profiles').select('full_name,phone,role').eq('id', user.id).maybeSingle(),
    supabase.from('business_accounts').select('id,business_name,business_type,tax_number,address,city').eq('profile_id', user.id).maybeSingle(),
  ]);
  if (profileError || !profile) {
    return <PageFrame title="الملف الشخصي" description="بياناتك وحسابك في DREAM."><EmptyState title="تعذر تحميل بيانات الحساب" detail="تعذر قراءة ملف المستخدم من Supabase." /></PageFrame>;
  }
  if (businessError) {
    return <PageFrame title="الملف الشخصي" description="بياناتك وحسابك في DREAM."><EmptyState title="تعذر تحميل بيانات النشاط" detail="تعذر قراءة ملف النشاط التجاري من Supabase." /></PageFrame>;
  }

  const orderResult = business
    ? await supabase.from('orders')
      .select('id,order_number,status,total,currency,created_at', { count: 'exact' })
      .eq('business_account_id', business.id)
      .order('created_at', { ascending: false })
      .limit(1)
    : null;

  const avatarValue = user.user_metadata?.picture ?? user.user_metadata?.avatar_url;
  let avatarUrl: string | null = null;
  if (typeof avatarValue === 'string') {
    try {
      const candidate = new URL(avatarValue);
      if (candidate.protocol === 'https:' && (candidate.hostname === 'googleusercontent.com' || candidate.hostname.endsWith('.googleusercontent.com'))) avatarUrl = candidate.toString();
    } catch { /* Invalid provider image URLs are not displayed. */ }
  }

  const roleLabel = roleLabels[profile.role] ?? 'حساب';
  return <PageFrame title="الملف الشخصي" description="إدارة بياناتك الشخصية والنشاط التجاري ومتابعة حسابك.">
    <AccountNavigation active="profile"/>
    {feedback.saved && <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-green-50 p-4 text-sm text-green-800"><CircleCheck className="h-4 w-4"/>تم حفظ البيانات الشخصية.</p>}
    {feedback.businessSaved && <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-green-50 p-4 text-sm text-green-800"><CircleCheck className="h-4 w-4"/>تم حفظ بيانات النشاط التجاري.</p>}
    {feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
      {feedback.error === 'validation' ? 'راجع الاسم ورقم التواصل.' : feedback.error === 'business-validation' ? 'راجع بيانات النشاط والعنوان والمدينة.' : feedback.error === 'phone-required' ? 'أدخل رقم تواصل صحيحًا في بياناتك الشخصية قبل حفظ بيانات النشاط.' : feedback.error === 'connection' ? 'تعذر الاتصال بقاعدة البيانات. حاول مرة أخرى.' : 'تعذر حفظ البيانات. تحقق من الاتصال وحاول مرة أخرى.'}
    </p>}

    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,.65fr)]">
      <div className="grid content-start gap-5">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            {avatarUrl ? <Image src={avatarUrl} alt="الصورة الشخصية" width={48} height={48} unoptimized className="h-12 w-12 rounded-full object-cover"/> : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f8f1d7] text-[#735e12]"><UserRound className="h-6 w-6"/></span>}
            <div className="min-w-0"><h2 className="font-semibold">البيانات الشخصية</h2><p dir="ltr" className="mt-1 truncate text-right text-xs text-stone-500">{user.email}</p></div>
            <span className="mr-auto rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">{roleLabel}</span>
          </div>
          <form action={updateOwnProfile} className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm">الاسم الكامل<input required minLength={2} maxLength={120} name="full_name" defaultValue={profile.full_name} autoComplete="name" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <label className="grid gap-2 text-sm">رقم التواصل<input maxLength={24} name="phone" type="tel" defaultValue={profile.phone ?? ''} autoComplete="tel" placeholder="مثال: ‎+20 100 000 0000" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <p className="text-xs leading-5 text-stone-500 sm:col-span-2">البريد الإلكتروني يُدار بأمان عبر خدمة تسجيل الدخول ولا يُعدّل من هذه الصفحة.</p>
            <button className="justify-self-start rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold text-stone-900 hover:bg-[#f1d65b]">حفظ البيانات الشخصية</button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8f1d7] text-[#735e12]"><Building2 className="h-5 w-5"/></span><div><h2 className="font-semibold">بيانات النشاط التجاري</h2><p className="mt-1 text-xs text-stone-500">تُحفظ في ملفك وتُستخدم تلقائيًا عند إتمام الطلب.</p></div></div>
          {business ? <form action={updateOwnBusinessProfile} className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm">اسم النشاط التجاري<input required minLength={2} maxLength={160} name="business_name" defaultValue={business.business_name} autoComplete="organization" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <label className="grid gap-2 text-sm">نوع النشاط<select required name="business_type" defaultValue={business.business_type} className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"><option value="" disabled>اختر نوع النشاط</option>{Object.entries(businessTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="grid gap-2 text-sm sm:col-span-2">عنوان النشاط والتسليم<input required minLength={5} maxLength={300} name="address" defaultValue={business.address ?? ''} autoComplete="street-address" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <label className="grid gap-2 text-sm">المدينة والمحافظة<input required minLength={2} maxLength={100} name="city" defaultValue={business.city ?? ''} autoComplete="address-level2" className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <label className="grid gap-2 text-sm">الرقم الضريبي <span className="text-xs font-normal text-stone-500">اختياري</span><input maxLength={60} name="tax_number" defaultValue={business.tax_number ?? ''} className="rounded-xl border border-stone-200 bg-[#fcfbf8] px-3 py-3 outline-none focus:border-[#c6a81d]"/></label>
            <p className="text-xs leading-5 text-stone-500 sm:col-span-2">رقم التواصل المستخدم للنشاط هو الرقم المحفوظ في بياناتك الشخصية: {profile.phone || 'غير مسجل بعد'}.</p>
            <button className="justify-self-start rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold text-stone-900 hover:bg-[#f1d65b]">حفظ بيانات النشاط</button>
          </form> : <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">لم يُعثر على ملف النشاط المرتبط بحسابك. أعد تسجيل الدخول، وإذا استمرت المشكلة تواصل مع الدعم؛ لم تُعرض بيانات تجريبية.</div>}
        </section>
      </div>

      <aside className="grid content-start gap-5">
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center gap-2"><PackageSearch className="h-5 w-5 text-[#8b7010]"/><h2 className="font-semibold">نشاط الطلبات</h2></div>
          {!business ? <p className="mt-3 text-sm leading-6 text-stone-500">لا يمكن عرض الطلبات قبل إعداد ملف النشاط.</p> : orderResult?.error ? <p role="alert" className="mt-3 text-sm leading-6 text-rose-700">تعذر تحميل ملخص الطلبات من قاعدة البيانات.</p> : <div className="mt-4">
            <p className="text-3xl font-semibold">{orderResult?.count ?? 0}</p>
            <p className="mt-1 text-xs text-stone-500">إجمالي الطلبات المسجلة لحسابك</p>
            {orderResult?.data?.[0] ? <Link href={`/account/orders/${orderResult.data[0].id}`} className="mt-4 block rounded-xl bg-stone-50 p-3 text-sm hover:bg-stone-100"><span className="font-medium">آخر طلب #{orderResult.data[0].order_number}</span><span className="mt-1 block text-xs text-stone-500">{orderStatusLabels[orderResult.data[0].status] ?? orderResult.data[0].status} · {formatDate(orderResult.data[0].created_at)} · {formatMoney(orderResult.data[0].total)}</span></Link> : <p className="mt-3 text-sm text-stone-500">لا توجد طلبات مسجلة حتى الآن.</p>}
          </div>}
          <Link href="/orders" className="mt-4 inline-flex text-sm font-medium text-[#8b7010]">عرض كل الطلبات ←</Link>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-[#8b7010]"/><h2 className="font-semibold">أمان الحساب</h2></div>
          <p className="mt-2 text-sm leading-6 text-stone-500">تُدار كلمة المرور من خلال خدمة المصادقة. استخدم رابط الاستعادة لإرسال رابط آمن إلى بريدك.</p>
          <Link href="/forgot-password" className="mt-4 inline-flex rounded-full border border-stone-300 px-4 py-2 text-sm hover:border-[#d8bc53]">استعادة كلمة المرور</Link>
        </section>
      </aside>
    </div>
  </PageFrame>;
}
