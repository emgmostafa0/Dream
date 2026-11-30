import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { PrintInvoiceButton } from './print-invoice-button';

export const instant = false;

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الفاتورة" description="تفاصيل فاتورة المبيعات."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعدادات النظام."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: profile } = await supabase.from('profiles').select('role,full_name').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin','sales','finance'].includes(profile.role)) notFound();
  const { data: invoice, error } = await supabase.from('sales_invoices').select('id,invoice_number,branch_id,warehouse_id,customer_account_id,created_by,status,payment_status,subtotal,discount_total,total,paid_total,balance_due,currency,notes,created_at').eq('id', id).maybeSingle();
  if (error) return <PageFrame title="الفاتورة" description="تفاصيل فاتورة المبيعات."><EmptyState title="بيانات الفاتورة غير متاحة" detail="تحقق من تحديث النظام وصلاحية الحساب."/></PageFrame>;
  if (!invoice) notFound();
  const [{ data: items }, { data: payments }, { data: branch }, { data: warehouse }, { data: customer }, { data: employee }] = await Promise.all([
    supabase.from('sales_invoice_items').select('id,sku_snapshot,name_snapshot,quantity,unit_price,discount,line_total').eq('invoice_id', id).order('id'),
    supabase.from('sales_invoice_payments').select('id,amount,method,received_at').eq('invoice_id', id).order('received_at'),
    supabase.from('branches').select('name,address,phone').eq('id', invoice.branch_id).maybeSingle(),
    supabase.from('warehouses').select('name').eq('id', invoice.warehouse_id).maybeSingle(),
    invoice.customer_account_id ? supabase.from('business_accounts').select('business_name,city').eq('id', invoice.customer_account_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('profiles').select('full_name').eq('id', invoice.created_by).maybeSingle(),
  ]);
  return <PageFrame title={`فاتورة #${invoice.invoice_number}`} description={`صدرت ${new Date(invoice.created_at).toLocaleString('ar-EG')}`}>
    <article className="mx-auto max-w-4xl rounded-2xl border border-stone-200 bg-white p-5 shadow-sm print:max-w-none print:border-0 print:shadow-none sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5"><div><h1 className="text-2xl font-black tracking-wide text-[#17160f]">DREAM</h1><p className="mt-1 text-sm text-stone-500">فاتورة بيع #{invoice.invoice_number}</p><p className="text-xs text-stone-500">{new Date(invoice.created_at).toLocaleString('ar-EG')}</p></div><PrintInvoiceButton/></header>
      <div className="grid gap-4 py-5 text-sm sm:grid-cols-3"><div><b>الفرع</b><p className="mt-1 text-stone-600">{branch?.name ?? '—'}{branch?.address ? ` · ${branch.address}` : ''}</p><p className="text-stone-500">{branch?.phone ?? ''}</p></div><div><b>العميل</b><p className="mt-1 text-stone-600">{customer?.business_name ?? 'عميل نقدي'}</p><p className="text-stone-500">{customer?.city ?? ''}</p></div><div><b>منفذ العملية</b><p className="mt-1 text-stone-600">{employee?.full_name ?? '—'}</p><p className="text-stone-500">المخزن: {warehouse?.name ?? '—'}</p></div></div>
      <div className="overflow-x-auto"><table className="min-w-full text-right text-sm"><thead className="border-y border-stone-200 bg-stone-50 text-xs text-stone-500"><tr><th className="px-3 py-3">المنتج</th><th className="px-3 py-3">رمز المنتج</th><th className="px-3 py-3">الكمية</th><th className="px-3 py-3">السعر</th><th className="px-3 py-3">الخصم</th><th className="px-3 py-3">الإجمالي</th></tr></thead><tbody>{(items ?? []).map((item) => <tr key={item.id} className="border-b border-stone-100"><td className="px-3 py-3 font-medium">{item.name_snapshot}</td><td dir="ltr" className="px-3 py-3 text-right">{item.sku_snapshot}</td><td className="px-3 py-3">{item.quantity}</td><td className="px-3 py-3">{Number(item.unit_price).toLocaleString('ar-EG')}</td><td className="px-3 py-3">{Number(item.discount).toLocaleString('ar-EG')}</td><td className="px-3 py-3 font-semibold">{Number(item.line_total).toLocaleString('ar-EG')}</td></tr>)}</tbody></table></div>
      <div className="mr-auto mt-5 grid max-w-xs gap-2 rounded-xl bg-stone-50 p-4 text-sm"><div className="flex justify-between"><span>الإجمالي الفرعي</span><b>{Number(invoice.subtotal).toLocaleString('ar-EG')} {invoice.currency}</b></div><div className="flex justify-between"><span>الخصم</span><b>{Number(invoice.discount_total).toLocaleString('ar-EG')} {invoice.currency}</b></div><div className="flex justify-between border-t border-stone-200 pt-2 text-base"><span>الإجمالي</span><b>{Number(invoice.total).toLocaleString('ar-EG')} {invoice.currency}</b></div><div className="flex justify-between"><span>المدفوع</span><b>{Number(invoice.paid_total).toLocaleString('ar-EG')} {invoice.currency}</b></div><div className="flex justify-between"><span>المتبقي</span><b>{Number(invoice.balance_due).toLocaleString('ar-EG')} {invoice.currency}</b></div></div>
      <footer className="mt-5 border-t border-stone-200 pt-4 text-xs text-stone-500"><p>طريقة الدفع: {(payments ?? []).map((payment) => payment.method).join('، ') || 'آجل'}</p>{invoice.notes && <p className="mt-2">ملاحظات: {invoice.notes}</p>}</footer>
    </article>
  </PageFrame>;
}
