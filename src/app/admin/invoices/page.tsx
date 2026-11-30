import Link from 'next/link';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const invoicePaymentLabels: Record<string, string> = { paid: 'مدفوعة', partial: 'مدفوعة جزئيًا', unpaid: 'غير مدفوعة' };

export const instant = false;

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string; payment?: string; branch?: string }> }) {
  const filters = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="فواتير المبيعات" description="الفواتير المعتمدة من نقطة البيع."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعدادات النظام."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="فواتير المبيعات" description="الفواتير المعتمدة من نقطة البيع."><EmptyState title="سجل الدخول أولًا" detail="تتطلب الفواتير جلسة موظف."/></PageFrame>;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin','sales','finance'].includes(profile.role)) return <PageFrame title="فواتير المبيعات" description="الفواتير المعتمدة من نقطة البيع."><EmptyState title="لا تملك صلاحية الوصول" detail="هذه الصفحة متاحة للموظفين المخولين."/></PageFrame>;
  let query = supabase.from('sales_invoices').select('id,invoice_number,branch_id,warehouse_id,payment_status,total,paid_total,balance_due,status,created_at').order('created_at', { ascending: false }).limit(200);
  if (filters.q?.trim() && /^\d+$/.test(filters.q.trim())) query = query.eq('invoice_number', Number(filters.q.trim()));
  if (filters.payment && ['paid','partial','unpaid'].includes(filters.payment)) query = query.eq('payment_status', filters.payment);
  if (filters.branch) query = query.eq('branch_id', filters.branch);
  const [{ data: invoices, error }, { data: branches }] = await Promise.all([query, supabase.from('branches').select('id,name').order('name')]);
  const branchNames = new Map((branches ?? []).map((branch) => [branch.id, branch.name]));
  return <PageFrame title="فواتير المبيعات" description="لا تحذف الفاتورة المعتمدة؛ استخدم الإلغاء أو المرتجع مع أثر مالي ومخزني موثق.">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><form className="flex flex-wrap gap-2"><input name="q" defaultValue={filters.q} inputMode="numeric" placeholder="رقم الفاتورة" className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"/><select name="payment" defaultValue={filters.payment ?? ''} className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"><option value="">كل حالات الدفع</option><option value="paid">مدفوعة</option><option value="partial">مدفوعة جزئيًا</option><option value="unpaid">غير مدفوعة</option></select><select name="branch" defaultValue={filters.branch ?? ''} className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"><option value="">كل الفروع</option>{(branches ?? []).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><button className="rounded-xl bg-stone-900 px-4 py-2 text-sm text-white">تصفية</button></form><Link href="/admin/pos" className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">فتح نقطة البيع</Link></div>
    {error ? <EmptyState title="تعذر تحميل الفواتير" detail="تحقق من اتصال قاعدة البيانات وصلاحية الحساب."/> : invoices?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">الفاتورة</th><th className="px-4 py-3">الفرع</th><th className="px-4 py-3">الدفع</th><th className="px-4 py-3">الإجمالي</th><th className="px-4 py-3">المتبقي</th><th className="px-4 py-3">التاريخ</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id} className="border-t border-stone-100"><td className="px-4 py-3 font-medium"><Link href={`/admin/invoices/${invoice.id}`} className="text-[#80680d] underline">#{invoice.invoice_number}</Link></td><td className="px-4 py-3">{branchNames.get(invoice.branch_id) ?? '—'}</td><td className="px-4 py-3">{invoicePaymentLabels[invoice.payment_status] ?? 'غير محددة'}</td><td className="px-4 py-3">{Number(invoice.total).toLocaleString('ar-EG')} جنيه</td><td className="px-4 py-3">{Number(invoice.balance_due).toLocaleString('ar-EG')} جنيه</td><td className="whitespace-nowrap px-4 py-3">{new Date(invoice.created_at).toLocaleString('ar-EG')}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد فواتير مطابقة" detail="ستظهر هنا فواتير البيع بعد إتمام عمليات البيع."/>}
  </PageFrame>;
}
