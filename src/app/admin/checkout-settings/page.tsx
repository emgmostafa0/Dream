import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createDiscountCoupon, saveCheckoutPaymentSettings, setDiscountCouponActive } from './actions';

export const instant = false;

export default async function CheckoutSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const feedback = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الدفع والتوصيل والخصومات" description="إعداد وسائل الدفع ورسوم الشحن وأكواد الخصم."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin/checkout-settings');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || (profile.role !== 'super_admin' && !['owner', 'admin', 'finance'].includes(profile.role))) return <PageFrame title="الدفع والتوصيل والخصومات" description="إعداد وسائل الدفع ورسوم الشحن وأكواد الخصم."><EmptyState title="لا تملك صلاحية الوصول" detail="هذه الإعدادات متاحة للمالك والإدارة والمالية." /></PageFrame>;
  const [{ data: settings, error: settingsError }, { data: coupons, error: couponsError }] = await Promise.all([
    supabase.from('checkout_payment_settings').select('instapay_account,vodafone_cash_number,office_phone,delivery_fee,cash_on_delivery_enabled').eq('id', true).maybeSingle(),
    supabase.from('discount_coupons').select('code,discount_type,discount_value,min_subtotal,max_redemptions,redemption_count,valid_from,valid_until,active').order('created_at', { ascending: false }),
  ]);
  return <PageFrame title="الدفع والتوصيل والخصومات" description="أرقام المكتب ورسوم التوصيل والأكواد التي تظهر في مسار إتمام الطلب.">
    {feedback.saved && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">تم حفظ التغييرات.</p>}
    {feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر الحفظ. راجع القيم، وتأكد أن كود الخصم غير مكرر.</p>}
    {settingsError ? <EmptyState title="تعذر تحميل إعدادات الدفع" detail="طبّق ترحيل الدفع والتوصيل ثم أعد المحاولة." /> : <form action={saveCheckoutPaymentSettings} className="mb-6 grid max-w-3xl gap-4 rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="font-semibold">وسائل الدفع ورسوم التوصيل</h2>
      <label className="grid gap-2 text-sm">حساب المكتب على إنستا باي<input name="instapay_account" defaultValue={settings?.instapay_account ?? ''} placeholder="رقم الهاتف أو عنوان الحساب" dir="ltr" className="rounded-xl border px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">رقم المكتب على فودافون كاش<input name="vodafone_cash_number" defaultValue={settings?.vodafone_cash_number ?? ''} placeholder="أدخل رقم الهاتف" dir="ltr" className="rounded-xl border px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">رقم المكتب للاستفسارات<input name="office_phone" defaultValue={settings?.office_phone ?? ''} placeholder="رقم التواصل" dir="ltr" className="rounded-xl border px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">رسوم التوصيل بالجنيه<input required type="number" min="0" step="0.01" name="delivery_fee" defaultValue={settings?.delivery_fee ?? 0} className="rounded-xl border px-3 py-3" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="cash_on_delivery_enabled" defaultChecked={settings?.cash_on_delivery_enabled ?? true} /> تفعيل الدفع عند الاستلام</label>
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">لا تُدخل بيانات دخول بنكية. أرقام التحويل المعروضة للعميل تُحفظ هنا، وإثبات التحويل يظل قيد المراجعة حتى تعتمده المالية.</p>
      <button className="justify-self-start rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ إعدادات الدفع والتوصيل</button>
    </form>}

    <section className="mb-6 grid gap-4 rounded-2xl border border-stone-200 bg-white p-5">
      <div><h2 className="font-semibold">إنشاء كود خصم</h2><p className="mt-1 text-xs text-stone-500">يُحتسب الخصم على قيمة المنتجات ويعاد التحقق منه عند تثبيت الطلب.</p></div>
      <form action={createDiscountCoupon} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm">الكود<input required name="code" minLength={3} maxLength={32} className="rounded-xl border px-3 py-3 uppercase" /></label>
        <label className="grid gap-2 text-sm">نوع الخصم<select name="discount_type" className="rounded-xl border px-3 py-3"><option value="percent">نسبة مئوية</option><option value="fixed">مبلغ ثابت</option></select></label>
        <label className="grid gap-2 text-sm">قيمة الخصم<input required type="number" min="0.01" step="0.01" name="discount_value" className="rounded-xl border px-3 py-3" /></label>
        <label className="grid gap-2 text-sm">أقل قيمة للمنتجات<input required type="number" min="0" step="0.01" name="min_subtotal" defaultValue="0" className="rounded-xl border px-3 py-3" /></label>
        <label className="grid gap-2 text-sm">حد الاستخدام (اختياري)<input type="number" min="1" name="max_redemptions" className="rounded-xl border px-3 py-3" /></label>
        <button className="self-end rounded-full bg-[#17160f] px-5 py-3 text-sm font-semibold text-white">إضافة الكود</button>
      </form>
    </section>

    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <h2 className="p-5 font-semibold">أكواد الخصم</h2>
      {couponsError ? <p className="p-5 text-sm text-rose-700">تعذر قراءة الأكواد.</p> : coupons?.length ? <div className="overflow-x-auto"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">الكود</th><th className="px-4 py-3">الخصم</th><th className="px-4 py-3">الحد الأدنى</th><th className="px-4 py-3">الاستخدام</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">إجراء</th></tr></thead><tbody>{coupons.map((coupon) => <tr key={coupon.code} className="border-t"><td dir="ltr" className="px-4 py-3 text-right font-semibold">{coupon.code}</td><td className="px-4 py-3">{coupon.discount_value}{coupon.discount_type === 'percent' ? '%' : ' ج.م'}</td><td className="px-4 py-3">{coupon.min_subtotal} ج.م</td><td className="px-4 py-3">{coupon.redemption_count}{coupon.max_redemptions ? ` / ${coupon.max_redemptions}` : ''}</td><td className="px-4 py-3">{coupon.active ? 'فعال' : 'متوقف'}</td><td className="px-4 py-3"><form action={setDiscountCouponActive}><input type="hidden" name="code" value={coupon.code}/><input type="hidden" name="active" value={coupon.active ? 'false' : 'true'}/><button className="text-[#80680d] underline">{coupon.active ? 'إيقاف' : 'تفعيل'}</button></form></td></tr>)}</tbody></table></div> : <p className="p-5 text-sm text-stone-500">لا توجد أكواد خصم.</p>}
    </section>
  </PageFrame>;
}
