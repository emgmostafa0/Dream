import { redirect } from 'next/navigation';
import { CheckoutSteps } from '@/components/checkout-steps';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { CheckoutPaymentForm } from '../payment-form';
import { ensureBusinessAccount } from '@/lib/business-registration';
import type { CheckoutPaymentSettings } from '../payment-form';
import { connection } from 'next/server';

export const instant = false;

const businessTypes = ['wholesale', 'wholesale_wholesaler', 'distributor', 'shop'];

export default async function CheckoutPaymentPage() {
  await connection();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="بيانات الطلب والدفع" description="استكمال بيانات التسليم وإرسال طلب الجملة."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/checkout/payment');
  const ensured = await ensureBusinessAccount(supabase, user);
  if (!ensured.ok) return <PageFrame title="بيانات الطلب والدفع" description="استكمال بيانات التسليم وإرسال طلب الجملة."><CheckoutSteps current={3}/><EmptyState title="تعذر إعداد ملف النشاط" detail="لم يتم إنشاء الطلب. أعد تحميل الصفحة، وإذا استمرت المشكلة تحقق من تسجيل الدخول وصلاحيات قاعدة البيانات." /></PageFrame>;

  const [{ data: account, error: accountError }, { data: profile, error: profileError }, { data: paymentSettings, error: paymentSettingsError }] = await Promise.all([
    supabase.from('business_accounts').select('business_name,business_type,tax_number,address,city').eq('profile_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle(),
    supabase.from('checkout_payment_settings').select('instapay_account,vodafone_cash_number,office_phone,delivery_fee,cash_on_delivery_enabled').eq('id', true).maybeSingle(),
  ]);
  if (accountError || profileError || paymentSettingsError) return <PageFrame title="بيانات الطلب والدفع" description="استكمال بيانات التسليم وإرسال طلب الجملة."><EmptyState title="تعذر تحميل بيانات الطلب والدفع" detail="لم يتم تغيير السلة. أعد المحاولة بعد التحقق من تطبيق ترحيلات الطلب والدفع." /></PageFrame>;
  if (!account) return <PageFrame title="بيانات الطلب والدفع" description="استكمال بيانات التسليم وإرسال طلب الجملة."><CheckoutSteps current={3}/><EmptyState title="تعذر إعداد ملف النشاط" detail="لم يتم إنشاء الطلب. أعد تحميل الصفحة لإعادة إعداد الملف ثم تابع." /></PageFrame>;
  if (!profile) return <PageFrame title="بيانات الطلب والدفع" description="استكمال بيانات التسليم وإرسال طلب الجملة."><EmptyState title="ملف المستخدم غير مكتمل" detail="تعذر قراءة بيانات التواصل المرتبطة بحسابك." /></PageFrame>;

  const values = {
    business_name: account.business_name ?? '',
    business_type: account.business_type ?? '',
    tax_number: account.tax_number ?? '',
    address: account.address ?? '',
    city: account.city ?? '',
    phone: profile.phone ?? '',
    full_name: profile.full_name ?? '',
  };
  const missing: ('business_name' | 'business_type' | 'address' | 'city' | 'phone')[] = [];
  if (values.business_name.trim().length < 2) missing.push('business_name');
  if (!businessTypes.includes(values.business_type)) missing.push('business_type');
  if (!/^[+0-9][0-9+() -]{6,23}$/.test(values.phone.trim())) missing.push('phone');
  if (values.address.trim().length < 5) missing.push('address');
  if (values.city.trim().length < 2) missing.push('city');

  const settings: CheckoutPaymentSettings = {
    instapay_account: paymentSettings?.instapay_account ?? null,
    vodafone_cash_number: paymentSettings?.vodafone_cash_number ?? null,
    office_phone: paymentSettings?.office_phone ?? null,
    delivery_fee: Number(paymentSettings?.delivery_fee ?? 0),
    cash_on_delivery_enabled: paymentSettings?.cash_on_delivery_enabled ?? false,
  };
  return <PageFrame title="بيانات الطلب والدفع" description="اختر طريقة الدفع وأدخل بيانات التوصيل لتأكيد طلبك."><CheckoutSteps current={3}/><CheckoutPaymentForm profile={values} missing={missing} settings={settings}/></PageFrame>;
}
