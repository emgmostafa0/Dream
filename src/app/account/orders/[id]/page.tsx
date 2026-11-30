import { notFound, redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { connection } from 'next/server';
import { PaymentProofUpload } from './payment-proof-upload';
import { displayOrderEventNote, orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from '@/lib/orders/labels';

export const instant = false;
export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await connection();
  const { id } = await params;
  const { created } = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="تفاصيل الطلب" description="تفاصيل طلب التاجر."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/account?next=${encodeURIComponent(`/account/orders/${id}`)}`);
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الحساب" detail="تعذر قراءة الحساب التجاري المرتبط بالمستخدم." /></PageFrame>;
  if (!account) notFound();
  const { data: order, error } = await supabase.from('orders').select('id,order_number,status,currency,total,subtotal,discount_total,shipping_total,created_at,delivery_business_name,delivery_contact_name,delivery_phone,delivery_address,delivery_city').eq('id', id).eq('business_account_id', account.id).maybeSingle();
  if (error) {
    console.error('Failed to load account order details', { code: error.code, message: error.message, orderId: id });
    return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الطلب" detail="تعذر قراءة بيانات هذا الطلب. حدّث الصفحة، وإذا استمرت المشكلة تواصل مع الدعم وأرسل رقم الطلب." /></PageFrame>;
  }
  if (!order) notFound();
  const [{ data: items, error: itemsError }, { data: payments, error: paymentsError }, { data: statusEvents }] = await Promise.all([
    supabase.from('order_items').select('id,sku_snapshot,name_snapshot,quantity,unit_price,line_total').eq('order_id', order.id),
    supabase.from('payments').select('id,amount,method,status,receipt_path,created_at').eq('order_id', order.id).order('created_at'),
    supabase.from('order_status_events').select('id,status,note,created_at').eq('order_id', order.id).order('created_at'),
  ]);
  const paymentsWithReceipt = await Promise.all((payments ?? []).map(async (payment) => {
    if (!payment.receipt_path) return { ...payment, receiptUrl: null };
    const { data } = await supabase.storage.from('order-payment-proofs').createSignedUrl(payment.receipt_path, 600);
    return { ...payment, receiptUrl: data?.signedUrl ?? null };
  }));
  return <PageFrame title={`الطلب رقم ${order.order_number}`} description={`حالة الطلب: ${orderStatusLabels[order.status] ?? 'قيد المتابعة'} · ${new Date(order.created_at).toLocaleDateString('ar-EG')}`}>
    {created === '1' && <div role="status" className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm leading-7 text-emerald-900"><strong>تم تسجيل طلبك بنجاح.</strong><p>حالة الدفع والتوصيل موضحة أدناه، وسيراجع الفريق إثبات التحويل قبل تأكيده.</p></div>}
    {!paymentsError && <section className="mb-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">حالة الدفع</h2>{paymentsWithReceipt.length ? <ul className="grid gap-3 text-sm">{paymentsWithReceipt.map((payment) => <li key={payment.id} className="grid gap-2 rounded-xl bg-stone-50 p-3"><div className="flex flex-wrap justify-between gap-2"><span>{paymentMethodLabels[payment.method] ?? 'وسيلة دفع أخرى'} · {paymentStatusLabels[payment.status] ?? 'قيد المتابعة'}</span><span>{formatMoney(payment.amount)} · {new Date(payment.created_at).toLocaleDateString('ar-EG')}</span></div>{payment.receiptUrl && <a href={payment.receiptUrl} target="_blank" rel="noreferrer" className="text-[#80680d] underline">عرض إيصال التحويل</a>}{['instapay','vodafone_cash'].includes(payment.method) && ['pending','rejected'].includes(payment.status) && <PaymentProofUpload orderId={order.id}/>}</li>)}</ul> : <p className="text-sm text-stone-600">لم تُسجل دفعة لهذا الطلب.</p>}</section>}
    <section className="mb-5 grid gap-2 rounded-2xl border border-stone-200 bg-white p-5 text-sm"><h2 className="font-semibold">ملخص المبلغ</h2><div className="flex justify-between"><span>قيمة المنتجات</span><span>{formatMoney(order.subtotal)}</span></div><div className="flex justify-between"><span>الخصم</span><span>− {formatMoney(order.discount_total)}</span></div><div className="flex justify-between"><span>رسوم التوصيل</span><span>{formatMoney(order.shipping_total)}</span></div><div className="flex justify-between border-t pt-2 font-semibold"><span>الإجمالي</span><span>{formatMoney(order.total)}</span></div></section>
    <section className="mb-5 rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">مسار تجهيز وتوصيل الطلب</h2>{statusEvents?.length ? <ol className="mt-4 grid gap-3">{statusEvents.map((event) => <li key={event.id} className="flex gap-3 text-sm"><span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#c5a51b]"/><span><strong>{orderStatusLabels[event.status] ?? 'حالة محدثة'}</strong><span className="mr-2 text-xs text-stone-500">{new Date(event.created_at).toLocaleString('ar-EG')}</span>{displayOrderEventNote(event.note, event.status) && <span className="mt-1 block text-stone-600">{displayOrderEventNote(event.note, event.status)}</span>}</span></li>)}</ol> : <p className="mt-3 text-sm text-stone-500">يظهر تحديث التوصيل هنا بعد تسجيله من إدارة المبيعات.</p>}</section>
    {(order.delivery_business_name || order.delivery_address) && <section className="mb-5 rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">بيانات التسليم لهذا الطلب</h2><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-stone-500">النشاط التجاري</dt><dd>{order.delivery_business_name ?? '—'}</dd></div><div><dt className="text-stone-500">المسؤول</dt><dd>{order.delivery_contact_name ?? '—'}</dd></div><div><dt className="text-stone-500">رقم التواصل</dt><dd dir="ltr" className="text-right">{order.delivery_phone ?? '—'}</dd></div><div><dt className="text-stone-500">العنوان</dt><dd>{[order.delivery_address, order.delivery_city].filter(Boolean).join('، ') || '—'}</dd></div></dl></section>}
    {itemsError ? <EmptyState title="تعذر تحميل بنود الطلب" detail="تحقق من سياسة أمان قراءة بنود الطلب." /> : <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">رمز المنتج</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">سعر الوحدة</th><th className="px-4 py-3">الإجمالي</th></tr></thead><tbody>{items?.map((item) => <tr key={item.id} className="border-t border-stone-100"><td className="px-4 py-3">{item.name_snapshot}</td><td dir="ltr" className="px-4 py-3 text-right">{item.sku_snapshot}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{formatMoney(item.unit_price)}</td><td className="px-4 py-3">{formatMoney(item.line_total)}</td></tr>)}</tbody><tfoot><tr className="border-t border-stone-200 font-semibold"><td colSpan={4} className="px-4 py-4">الإجمالي بالجنيه المصري</td><td className="px-4 py-4">{formatMoney(order.total)}</td></tr></tfoot></table></div>}
  </PageFrame>;
}
