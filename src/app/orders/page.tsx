import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { formatDate, formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;

export default async function OrdersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="متابعة الطلبات" description="تابع حالة طلبات الجملة الخاصة بحسابك."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/orders');
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id,status').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="طلباتي" description="طلبات الحساب التجاري."><EmptyState title="تعذر تحميل الحساب التجاري" detail="تعذر قراءة حسابك التجاري من Supabase." /></PageFrame>;
  if (!account) return <PageFrame title="طلباتي" description="طلبات الحساب التجاري."><EmptyState title="لا يوجد حساب تجاري مرتبط" detail="قدّم طلب اعتماد نشاطك أولاً ليتم ربطه بحسابك." /></PageFrame>;
  const { data: orders, error } = await supabase.from('orders').select('id,order_number,status,total,currency,created_at').eq('business_account_id', account.id).order('created_at', { ascending: false }).limit(50);
  return <PageFrame title="طلباتي" description="طلبات مرتبطة بحسابك التجاري مباشرة من Supabase.">{error ? <EmptyState title="تعذر تحميل الطلبات" detail="تحقق من صلاحيات Data API وسياسة RLS للطلبات." /> : orders?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">رقم الطلب</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">الإجمالي</th><th className="px-4 py-3">التاريخ</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-stone-100"><td className="px-4 py-3"><Link href={`/account/orders/${order.id}`} className="text-[#8b7010]">#{order.order_number}</Link></td><td className="px-4 py-3">{order.status}</td><td className="px-4 py-3">{formatMoney(order.total)} {order.currency}</td><td className="px-4 py-3">{formatDate(order.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد طلبات بعد" detail="ستظهر هنا الطلبات المسجلة لحسابك." />}</PageFrame>;
}
