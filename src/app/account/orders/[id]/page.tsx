import { notFound, redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;
export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="تفاصيل الطلب" description="تفاصيل طلب التاجر."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/account?next=${encodeURIComponent(`/account/orders/${id}`)}`);
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الحساب" detail="تعذر قراءة الحساب التجاري المرتبط بالمستخدم." /></PageFrame>;
  if (!account) notFound();
  const { data: order, error } = await supabase.from('orders').select('id,order_number,status,currency,total,subtotal,created_at').eq('id', id).eq('business_account_id', account.id).maybeSingle();
  if (error) return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الطلب" detail="تحقق من الاتصال وسياسة RLS للطلبات." /></PageFrame>;
  if (!order) notFound();
  const { data: items, error: itemsError } = await supabase.from('order_items').select('id,sku_snapshot,name_snapshot,quantity,unit_price,line_total').eq('order_id', order.id);
  return <PageFrame title={`الطلب #${order.order_number}`} description={`حالة الطلب: ${order.status} · ${new Date(order.created_at).toLocaleDateString('ar-EG')}`}>{itemsError ? <EmptyState title="تعذر تحميل بنود الطلب" detail="تحقق من سياسة RLS لجدول order_items." /> : <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">سعر الوحدة</th><th className="px-4 py-3">الإجمالي</th></tr></thead><tbody>{items?.map((item) => <tr key={item.id} className="border-t border-stone-100"><td className="px-4 py-3">{item.name_snapshot}</td><td className="px-4 py-3">{item.sku_snapshot}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{formatMoney(item.unit_price)}</td><td className="px-4 py-3">{formatMoney(item.line_total)}</td></tr>)}</tbody><tfoot><tr className="border-t border-stone-200 font-semibold"><td colSpan={4} className="px-4 py-4">الإجمالي ({order.currency})</td><td className="px-4 py-4">{formatMoney(order.total)}</td></tr></tfoot></table></div>}</PageFrame>;
}
