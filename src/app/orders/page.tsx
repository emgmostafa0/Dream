import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { AccountNavigation } from '@/components/account-navigation';
import { formatDate, formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { orderStatusLabels } from '@/lib/orders/labels';

export const instant = false;

export default async function OrdersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="متابعة الطلبات" description="تابع حالة طلبات الجملة الخاصة بحسابك."><AccountNavigation active="orders"/><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/orders');
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="طلباتي" description="طلبات الحساب التجاري."><AccountNavigation active="orders"/><EmptyState title="تعذر تحميل الحساب التجاري" detail="تعذر قراءة حسابك التجاري من قاعدة البيانات." /></PageFrame>;
  if (!account) return <PageFrame title="طلباتي" description="طلبات الحساب التجاري."><AccountNavigation active="orders"/><EmptyState title="ملف النشاط غير جاهز" detail="تعذر العثور على ملف النشاط المرتبط بحسابك. سجّل الدخول مجددًا أو تواصل مع الدعم." /></PageFrame>;
  const { data: orders, error } = await supabase.from('orders').select('id,order_number,status,total,currency,created_at').eq('business_account_id', account.id).order('created_at', { ascending: false }).limit(50);
  return <PageFrame title="طلباتي" description="تابع حالة طلبات الجملة المسجلة على حسابك."><AccountNavigation active="orders"/>{error ? <EmptyState title="تعذر تحميل الطلبات" detail="تحقق من صلاحية الوصول إلى الطلبات." /> : orders?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">رقم الطلب</th><th className="px-4 py-3">الحالة</th><th className="px-4 py-3">الإجمالي</th><th className="px-4 py-3">التاريخ</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-stone-100"><td className="px-4 py-3"><Link href={`/account/orders/${order.id}`} className="text-[#8b7010]">{order.order_number}</Link></td><td className="px-4 py-3">{orderStatusLabels[order.status] ?? 'قيد المتابعة'}</td><td className="px-4 py-3">{formatMoney(order.total)}</td><td className="px-4 py-3">{formatDate(order.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد طلبات بعد" detail="ستظهر طلباتك هنا بعد إتمامها." />}</PageFrame>;
}
