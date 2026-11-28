import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;
export default async function NotificationsPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إشعارات الحساب" description="إشعارات حساب التاجر."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="إشعارات الحساب" description="إشعارات حساب التاجر."><EmptyState title="سجل الدخول أولاً" detail="الإشعارات خاصة بحسابك." /></PageFrame>;
  return <PageFrame title="إشعارات الحساب" description="حالة خدمة الإشعارات."><EmptyState title="جدول الإشعارات غير موجود في المخطط الحالي" detail="تم التحقق من جلسة الحساب؛ لكن migration الحالية لا تنشئ جدول إشعارات." /></PageFrame>;
}
