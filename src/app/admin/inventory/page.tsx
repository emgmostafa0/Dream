import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { recordInventoryAdjustment, transferInventory } from './actions';

export const instant = false;

type Params = { error?: string; success?: string };
type Warehouse = { id: string; code: string | null; name: string; branch_id: string | null; active: boolean };
type Product = { id: string; sku: string; name: string };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Params> }) {
  const feedback = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إدارة المخزون" description="أرصدة فعلية وحركات مخزون موثقة."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="إدارة المخزون" description="أرصدة فعلية وحركات مخزون موثقة."><EmptyState title="سجل الدخول أولًا" detail="تتطلب إدارة المخزون جلسة موظف." /></PageFrame>;
  const { data: canView, error: permissionError } = await supabase.rpc('has_permission', { required_permission: 'inventory:view' });
  if (permissionError || !canView) return <PageFrame title="إدارة المخزون" description="أرصدة فعلية وحركات مخزون موثقة."><EmptyState title="لا تملك صلاحية عرض المخزون" detail="اطلب صلاحية inventory:view من مدير النظام." /></PageFrame>;
  const [{ data: canUpdate }, { data: canApprove }] = await Promise.all([
    supabase.rpc('has_permission', { required_permission: 'inventory:update' }),
    supabase.rpc('has_permission', { required_permission: 'inventory:approve' }),
  ]);

  const [{ data: warehouses, error: warehousesError }, { data: products, error: productsError }, { data: balances, error: balancesError }, { data: movements, error: movementsError }] = await Promise.all([
    supabase.from('warehouses').select('id,code,name,branch_id,active').order('name').limit(500),
    supabase.from('products').select('id,sku,name').eq('active', true).order('name').limit(500),
    supabase.from('inventory_balances').select('warehouse_id,product_id,quantity,updated_at').order('updated_at', { ascending: false }).limit(500),
    supabase.from('inventory_movements').select('id,warehouse_id,product_id,quantity_delta,reason,reference_type,reference_id,created_by,notes,created_at').order('created_at', { ascending: false }).limit(100),
  ]);
  const warehouseRows = (warehouses ?? []) as Warehouse[];
  const productRows = (products ?? []) as Product[];
  const warehouseNames = new Map(warehouseRows.map((warehouse) => [warehouse.id, warehouse.name]));
  const productNames = new Map(productRows.map((product) => [product.id, product.name]));
  const setupError = warehousesError || productsError;
  const dataError = balancesError || movementsError;

  return <PageFrame title="إدارة المخزون" description="التسويات والتحويلات تُنفذ داخل معاملات قاعدة البيانات، وتُحفظ كل حركة في سجل غير قابل للتعديل من التطبيق.">
    {feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'permission' ? 'لا تملك صلاحية تنفيذ الحركة أو اعتماد التسوية.' : feedback.error === 'stock' ? 'تعذر تنفيذ الحركة. تحقق من المخزون والبيانات.' : feedback.error === 'validation' ? 'راجع الكمية والمخزن والمنتج المحدد.' : feedback.error === 'connection' ? 'انقطع الاتصال بالخادم. لم يتم تأكيد الحركة؛ أعد المحاولة.' : 'تعذر حفظ الحركة. لم يتم اعتماد أي تغيير جزئي.'}</p>}
    {feedback.success && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{feedback.success === 'transfer' ? 'تم التحويل وتسجيل حركتي الصرف والإضافة.' : 'تم تسجيل التسوية وتحديث الرصيد.'}</p>}
    {setupError ? <EmptyState title="تعذر تحميل بيانات المخزون" detail="تحقق من صلاحيات الوصول إلى المنتجات والمخازن." /> : !warehouseRows.some((warehouse) => warehouse.active) || !productRows.length ? <EmptyState title="لا توجد بيانات تشغيلية كافية" detail="أضف مخزنًا نشطًا ومنتجًا نشطًا قبل تسجيل حركات المخزون." /> : <>
      {canUpdate ? <div className="mb-6 grid gap-5 xl:grid-cols-2">
        <form action={recordInventoryAdjustment} className="grid content-start gap-3 rounded-2xl border border-stone-200 bg-white p-5">
          <input type="hidden" name="idempotency_key" value={crypto.randomUUID()} />
          <h2 className="font-semibold">تسوية المخزون</h2>
          <p className="text-xs leading-6 text-stone-500">استخدم التسوية لتسجيل فرق جرد موثق. لا يسمح النظام بخفض الرصيد عن صفر.</p>
          <label className="grid gap-1 text-sm">المخزن<select name="warehouse_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر المخزن</option>{warehouseRows.filter((warehouse) => warehouse.active).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code ?? '—'}</option>)}</select></label>
          <label className="grid gap-1 text-sm">المنتج<select name="product_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر المنتج</option>{productRows.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">نوع التسوية<select name="direction" required className="rounded-lg border px-3 py-2"><option value="adjustment_in">زيادة جرد</option>{canApprove && <option value="adjustment_out">نقص جرد</option>}</select></label><label className="grid gap-1 text-sm">الكمية<input name="quantity" type="number" min="1" max="1000000" step="1" required className="rounded-lg border px-3 py-2" /></label></div>
          <label className="grid gap-1 text-sm">تكلفة الوحدة (اختياري)<input name="unit_cost" type="number" min="0" step="0.01" className="rounded-lg border px-3 py-2" /></label>
          <label className="grid gap-1 text-sm">ملاحظة الجرد<textarea name="notes" maxLength={1000} className="min-h-20 rounded-lg border px-3 py-2" /></label>
          <button className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">تسجيل التسوية</button>
        </form>

        <form action={transferInventory} className="grid content-start gap-3 rounded-2xl border border-stone-200 bg-white p-5">
          <input type="hidden" name="idempotency_key" value={crypto.randomUUID()} />
          <h2 className="font-semibold">تحويل بين المخازن</h2>
          <p className="text-xs leading-6 text-stone-500">يُسجل التحويل كخصم وإضافة مترابطين، ولا يكتمل أحد الطرفين وحده.</p>
          <label className="grid gap-1 text-sm">من المخزن<select name="source_warehouse_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر المخزن المصدر</option>{warehouseRows.filter((warehouse) => warehouse.active).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code ?? '—'}</option>)}</select></label>
          <label className="grid gap-1 text-sm">إلى المخزن<select name="destination_warehouse_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر المخزن الوجهة</option>{warehouseRows.filter((warehouse) => warehouse.active).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} · {warehouse.code ?? '—'}</option>)}</select></label>
          <label className="grid gap-1 text-sm">المنتج<select name="product_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر المنتج</option>{productRows.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></label>
          <label className="grid gap-1 text-sm">الكمية<input name="quantity" type="number" min="1" max="1000000" step="1" required className="rounded-lg border px-3 py-2" /></label>
          <label className="grid gap-1 text-sm">ملاحظة<textarea name="notes" maxLength={1000} className="min-h-20 rounded-lg border px-3 py-2" /></label>
          <button className="rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white">تنفيذ التحويل</button>
        </form>
      </div> : <p className="mb-6 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">لديك صلاحية القراءة فقط؛ اطلب inventory:update لتنفيذ التحويلات والتسويات.</p>}

      {dataError ? <EmptyState title="تعذر قراءة الأرصدة أو سجل الحركات" detail="تحقق من صلاحيات المخزون وسياسات الفرع والمخزن." /> : <>
        <section className="mb-6"><h2 className="mb-3 font-semibold">الأرصدة الظاهرة (حتى 500 سجل)</h2>{balances?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">المخزن</th><th className="px-4 py-3">الرصيد</th><th className="px-4 py-3">آخر تحديث</th></tr></thead><tbody>{balances.map((balance) => <tr key={`${balance.warehouse_id}:${balance.product_id}`} className="border-t border-stone-100"><td className="px-4 py-3">{productNames.get(balance.product_id) ?? 'منتج غير ظاهر'}</td><td className="px-4 py-3">{warehouseNames.get(balance.warehouse_id) ?? 'مخزن غير ظاهر'}</td><td className="px-4 py-3 font-semibold">{balance.quantity}</td><td className="whitespace-nowrap px-4 py-3">{new Date(balance.updated_at).toLocaleString('ar-EG')}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد أرصدة مسجلة" detail="ستظهر الأرصدة بعد تسجيل أول حركة مخزون." />}</section>
        <section><h2 className="mb-3 font-semibold">سجل الحركات الأخيرة</h2>{movements?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">التاريخ</th><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">المخزن</th><th className="px-4 py-3">النوع</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">المرجع/الملاحظة</th></tr></thead><tbody>{movements.map((movement) => <tr key={movement.id} className="border-t border-stone-100"><td className="whitespace-nowrap px-4 py-3">{new Date(movement.created_at).toLocaleString('ar-EG')}</td><td className="px-4 py-3">{productNames.get(movement.product_id) ?? 'منتج غير ظاهر'}</td><td className="px-4 py-3">{warehouseNames.get(movement.warehouse_id) ?? 'مخزن غير ظاهر'}</td><td className="px-4 py-3">{movement.reason}</td><td dir="ltr" className="px-4 py-3 text-right">{movement.quantity_delta > 0 ? '+' : ''}{movement.quantity_delta}</td><td className="px-4 py-3">{movement.reference_id ?? movement.notes ?? '—'}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد حركات مخزون" detail="ستُعرض هنا التسويات والتحويلات وعمليات البيع الموثقة." />}</section>
      </>}
    </>}
  </PageFrame>;
}
