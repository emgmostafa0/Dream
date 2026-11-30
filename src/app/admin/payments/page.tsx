import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/supabase/data';
import { reviewPayment } from '@/app/admin/checkout-settings/actions';
import { paymentMethodLabels } from '@/lib/orders/labels';

export const instant = false;

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const feedback = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="مراجعة المدفوعات" description="مراجعة إيصالات التحويلات الواردة."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin/payments');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || (profile.role !== 'super_admin' && !['owner', 'admin', 'finance'].includes(profile.role))) return <PageFrame title="مراجعة المدفوعات" description="مراجعة إيصالات التحويلات الواردة."><EmptyState title="لا تملك صلاحية الوصول" detail="المراجعة متاحة للمالك والإدارة والمالية." /></PageFrame>;
  const { data: payments, error } = await supabase.from('payments').select('id,order_id,amount,method,status,receipt_path,created_at').eq('status', 'under_review').order('created_at', { ascending: true });
  const orderIds = [...new Set((payments ?? []).map((payment) => payment.order_id))];
  const { data: orders } = orderIds.length ? await supabase.from('orders').select('id,order_number,business_account_id').in('id', orderIds) : { data: [] };
  const accountIds = [...new Set((orders ?? []).map((order) => order.business_account_id))];
  const { data: accounts } = accountIds.length ? await supabase.from('business_accounts').select('id,business_name,city').in('id', accountIds) : { data: [] };
  const orderById = new Map((orders ?? []).map((order) => [order.id, order]));
  const accountById = new Map((accounts ?? []).map((account) => [account.id, account]));
  const pending = await Promise.all((payments ?? []).map(async (payment) => {
    const { data } = payment.receipt_path ? await supabase.storage.from('order-payment-proofs').createSignedUrl(payment.receipt_path, 600) : { data: null };
    return { ...payment, receiptUrl: data?.signedUrl ?? null };
  }));
  return <PageFrame title="مراجعة المدفوعات" description="تحقق من إيصال التحويل ثم اعتمده أو ارفضه. لا يُعتمد الدفع آليًا.">
    {feedback.saved && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">تم تحديث حالة الدفع.</p>}
    {feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر تحديث حالة الدفع.</p>}
    {error ? <EmptyState title="تعذر تحميل المدفوعات" detail="تحقق من صلاحية الوصول إلى المدفوعات." /> : pending.length ? <div className="grid gap-4">{pending.map((payment) => {
      const order = orderById.get(payment.order_id);
      const account = order ? accountById.get(order.business_account_id) : null;
      return <article key={payment.id} className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-5 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid content-start gap-2 text-sm"><h2 className="font-semibold">{order ? <Link href={`/admin/orders/${order.id}`} className="text-[#80680d] underline">الطلب رقم {order.order_number}</Link> : 'طلب'}</h2><p>التاجر: {account?.business_name || '—'} · {account?.city || '—'}</p><p>وسيلة الدفع: {paymentMethodLabels[payment.method] ?? 'وسيلة دفع أخرى'} · المبلغ: {formatMoney(payment.amount)}</p><p className="text-xs text-stone-500">تاريخ الاستلام: {new Date(payment.created_at).toLocaleString('ar-EG')}</p><div className="flex gap-3 pt-2"><form action={reviewPayment}><input type="hidden" name="payment_id" value={payment.id}/><input type="hidden" name="decision" value="approved"/><button className="rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white">اعتماد الإيصال</button></form><form action={reviewPayment}><input type="hidden" name="payment_id" value={payment.id}/><input type="hidden" name="decision" value="rejected"/><button className="rounded-full border border-rose-300 px-5 py-2.5 text-sm text-rose-700">رفض الإيصال</button></form></div></div>
        {payment.receiptUrl ? <a href={payment.receiptUrl} target="_blank" rel="noreferrer" aria-label="عرض إيصال التحويل"><Image src={payment.receiptUrl} alt="إيصال التحويل" width={640} height={480} unoptimized className="max-h-72 w-full rounded-xl border object-contain"/></a> : <div className="flex min-h-40 items-center justify-center rounded-xl bg-stone-50 text-sm text-stone-500">لم يرفق العميل صورة إيصال</div>}
      </article>;
    })}</div> : <EmptyState title="لا توجد تحويلات بانتظار المراجعة" detail="ستظهر هنا إيصالات إنستا باي وفودافون كاش بعد رفعها من الطلب." />}
  </PageFrame>;
}
