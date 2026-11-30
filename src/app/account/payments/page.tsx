import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { AccountNavigation } from '@/components/account-navigation';
import { formatDate, formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;
export default async function AccountPaymentsPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك."><AccountNavigation active="payments"/><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/payments');
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك."><AccountNavigation active="payments"/><EmptyState title="تعذر تحميل الحساب" detail="تعذر قراءة حسابك التجاري." /></PageFrame>;
  if (!account) return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك."><AccountNavigation active="payments"/><EmptyState title="ملف النشاط غير جاهز" detail="تعذر العثور على ملف النشاط المرتبط بحسابك. سجّل الدخول مجددًا أو تواصل مع الدعم." /></PageFrame>;
  const { data: orders, error: ordersError } = await supabase.from('orders').select('id,order_number').eq('business_account_id', account.id);
  if (ordersError) return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك."><AccountNavigation active="payments"/><EmptyState title="تعذر قراءة الطلبات" detail="تحقق من سياسة RLS لجدول orders." /></PageFrame>;
  const orderIds = orders?.map((order) => order.id) ?? [];
  if (!orderIds.length) return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك."><AccountNavigation active="payments"/><EmptyState title="لا توجد مدفوعات" detail="لا توجد طلبات مسجلة لهذا الحساب." /></PageFrame>;
  const { data: payments, error } = await supabase.from('payments').select('id,order_id,amount,method,status,created_at').in('order_id', orderIds).order('created_at', { ascending: false });
  const orderNumbers = new Map(orders?.map((order) => [order.id, order.order_number]));
  return <PageFrame title="مدفوعاتي" description="المدفوعات المرتبطة بطلباتك التجارية."><AccountNavigation active="payments"/>{error ? <EmptyState title="تعذر تحميل المدفوعات" detail="تحقق من صلاحية قراءة جدول payments وسياسة RLS." /> : payments?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">الطلب</th><th className="px-4 py-3">المبلغ</th><th className="px-4 py-3">الوسيلة</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">التاريخ</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id} className="border-t border-stone-100"><td className="px-4 py-3">#{orderNumbers.get(payment.order_id)}</td><td className="px-4 py-3">{formatMoney(payment.amount)}</td><td className="px-4 py-3">{payment.method}</td><td className="px-4 py-3">{payment.status}</td><td className="px-4 py-3">{formatDate(payment.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد مدفوعات" detail="لا توجد مدفوعات مسجلة على طلباتك." />}</PageFrame>;
}
