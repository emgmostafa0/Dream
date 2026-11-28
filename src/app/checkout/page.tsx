import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { CheckoutCart } from '@/components/cart';
import { submitWholesaleOrder } from './actions';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;
export default async function CheckoutPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/checkout');
  const { data: account, error } = await supabase.from('business_accounts').select('status').eq('profile_id', user.id).maybeSingle();
  if (error) return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="تعذر التحقق من الحساب" detail="تعذر قراءة حالة النشاط التجاري." /></PageFrame>;
  if (account?.status !== 'approved') return <PageFrame title="إتمام طلب الجملة" description="إرسال طلب جملة إلى فريق DREAM."><EmptyState title="اعتماد النشاط مطلوب" detail="أكمل اعتماد حساب التاجر قبل إرسال طلبات الجملة." /></PageFrame>;
  return <PageFrame title="إتمام طلب الجملة" description="تحسب قاعدة البيانات الأسعار وتتحقق من الكميات قبل تسجيل الطلب."><CheckoutCart submit={submitWholesaleOrder} /></PageFrame>;
}
