import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { CheckoutSteps } from '@/components/checkout-steps';
import { CheckoutReview } from './review';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ensureBusinessAccount } from '@/lib/business-registration';

export const instant = false;
export default async function CheckoutPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق دريم."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/checkout');
  const ensured = await ensureBusinessAccount(supabase, user);
  if (!ensured.ok) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="تعذر إعداد ملف النشاط" detail="لم يتم إرسال الطلب. أعد تحميل الصفحة، وإذا استمرت المشكلة تحقق من تسجيل الدخول وصلاحيات قاعدة البيانات." /></PageFrame>;
  const { data: account, error } = await supabase.from('business_accounts').select('id').eq('profile_id', user.id).maybeSingle();
  if (error) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="تعذر التحقق من الحساب" detail="تعذر قراءة ملف النشاط التجاري." /></PageFrame>;
  if (!account) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="تعذر إعداد ملف النشاط" detail="لم يتم إنشاء الطلب. أعد تحميل الصفحة لإعادة إعداد الملف ثم تابع." /></PageFrame>;
  return <PageFrame title="مراجعة بيانات الطلب" description="راجع المنتجات والكميات وأسعار الجملة قبل الانتقال للخطوة الأخيرة."><CheckoutSteps current={2}/><CheckoutReview/></PageFrame>;
}
