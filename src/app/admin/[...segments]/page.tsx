import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveCategory, saveProduct } from '../actions';
import { isAdministrativeRole } from '@/lib/auth/roles';
import { ProductBarcodeField } from '@/components/barcode-scanner';
import { ProductImageManager } from '@/components/admin/product-image-manager';
import { productImageUrl } from '@/lib/storefront/images';
import Image from 'next/image';

export const instant = false;

const modules: Record<string, { title: string; table?: string; select?: string; sort?: string }> = {
  products: { title: 'المنتجات', table: 'products', select: 'id,sku,name,brand,active,min_order_qty,created_at' },
  categories: { title: 'الأقسام', table: 'categories', select: 'id,name,slug,active,created_at' },
  brands: { title: 'العلامات التجارية', table: 'products', select: 'id,brand,sku,name,active,created_at' },
  customers: { title: 'العملاء', table: 'business_accounts', select: 'id,business_name,business_type,status,tier_id,city,created_at' },
  'customer-approvals': { title: 'طلبات اعتماد التجار', table: 'business_accounts', select: 'id,business_name,business_type,status,city,created_at' },
  orders: { title: 'الطلبات', table: 'orders', select: 'id,order_number,business_account_id,status,total,currency,created_at' },
  payments: { title: 'المدفوعات', table: 'payments', select: 'id,order_id,amount,method,status,reviewed_at,created_at' },
  pricing: { title: 'الأسعار', table: 'product_prices', select: 'id,price_list_id,product_id,unit_price,min_qty,valid_from,valid_until,active,created_at' },
  'payment-reviews': { title: 'مراجعة المدفوعات', table: 'payments', select: 'id,order_id,amount,method,status,reviewed_at,created_at' },
  inventory: { title: 'المخزون', table: 'inventory_balances', select: 'warehouse_id,product_id,quantity,updated_at', sort: 'updated_at' },
  warehouses: { title: 'المخازن', table: 'warehouses', select: 'id,branch_id,name,active,created_at' },
  branches: { title: 'الفروع', table: 'branches', select: 'id,name,address,active,created_at' },
  'audit-logs': { title: 'سجل التدقيق', table: 'audit_log', select: 'id,actor_id,action,entity_type,entity_id,created_at' },
};
const reserved = new Set(['dashboard', 'products/new', 'brands', 'pricing', 'stock-transfers', 'stock-counts', 'barcodes', 'suppliers', 'purchases', 'sales', 'invoices', 'returns', 'employees', 'roles', 'permissions', 'cashboxes', 'expenses', 'accounts', 'reports', 'notifications', 'settings']);
const pageRoles: Record<string, string[]> = {
  products: ['owner', 'admin', 'warehouse'], 'products/new': ['owner', 'admin', 'warehouse'],
  categories: ['owner', 'admin'], brands: ['owner', 'admin', 'warehouse'], pricing: ['owner', 'admin', 'finance'],
  customers: ['owner', 'admin', 'sales', 'support'], 'customer-approvals': ['owner', 'admin', 'sales'],
  orders: ['owner', 'admin', 'sales', 'finance', 'support'], payments: ['owner', 'admin', 'finance'],
  'payment-reviews': ['owner', 'admin', 'finance'], inventory: ['owner', 'admin', 'warehouse'], employees: ['super_admin'],
  warehouses: ['owner', 'admin', 'warehouse'], branches: ['owner', 'admin'], 'audit-logs': ['owner', 'admin'],
};

export default async function AdminSection({ params, searchParams }: { params: Promise<{ segments: string[] }>; searchParams: Promise<{ error?: string; success?: string; barcode?: string }> }) {
  const { segments } = await params;
  const feedback = await searchParams;
  const path = segments.join('/');
  if (path === 'dashboard') redirect('/admin');
  const config = modules[path];
  const isEntityPath = segments.length === 2 && ['products', 'categories', 'orders', 'customers', 'purchases'].includes(segments[0]);
  if (!config && !reserved.has(path) && !isEntityPath) notFound();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title={config?.title ?? path} description="وحدة الإدارة."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/account?next=${encodeURIComponent(`/admin/${path}`)}`);
  const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profileError || !profile || !isAdministrativeRole(profile.role)) return <PageFrame title={config?.title ?? path} description="الوحدة محمية بصلاحيات الموظفين."><EmptyState title="لا تملك صلاحية الوصول" detail="سجل الدخول بحساب موظف مصرح له." /></PageFrame>;
  const permissionKey = pageRoles[path] ? path : pageRoles[segments[0]] ? segments[0] : null;
  if (profile.role !== 'super_admin' && permissionKey && !pageRoles[permissionKey].includes(profile.role)) return <PageFrame title={config?.title ?? path} description="الوحدة محمية بصلاحيات الموظفين."><EmptyState title="لا تملك صلاحية هذه الوحدة" detail="دور حسابك لا يسمح بفتح بيانات هذه الصفحة." /></PageFrame>;
  if (path === 'products/new' || (segments[0] === 'products' && segments.length === 2 && path !== 'products/new')) {
    const isNew = path === 'products/new';
    const productId = isNew ? undefined : segments[1];
    const validId = !productId || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId);
    if (!validId) notFound();
    const [{ data: product }, { data: categories }, { data: images }] = await Promise.all([
      productId ? supabase.from('products').select('id,sku,barcode,name,brand,description,category_id,min_order_qty,active').eq('id', productId).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from('categories').select('id,name').eq('active', true).order('name'),
      productId ? supabase.from('product_images').select('id,storage_path,alt_text,sort_order').eq('product_id', productId).order('sort_order') : Promise.resolve({ data: [] }),
    ]);
    if (productId && !product) notFound();
    return <PageFrame title={isNew ? 'إضافة منتج' : 'تعديل المنتج'} description="يحفظ النموذج مباشرة في جدول products بعد التحقق من دور الموظف.">{feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'validation' ? 'راجع بيانات المنتج المدخلة.' : feedback.error === 'barcode-duplicate' ? 'هذا الباركود مرتبط بالفعل بمنتج آخر.' : feedback.error === 'barcode-check' ? 'تعذر التحقق من تكرار الباركود. حاول مرة أخرى.' : 'تعذر حفظ المنتج؛ تحقق من SKU والصلاحيات والاتصال.'}</p>}<form action={saveProduct} className="grid max-w-2xl gap-4 rounded-2xl border border-stone-200 bg-white p-6">
      {product?.id && <input type="hidden" name="id" value={product.id} />}
      <label className="grid gap-2 text-sm">SKU<input required name="sku" defaultValue={product?.sku} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">اسم المنتج<input required name="name" defaultValue={product?.name} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <ProductBarcodeField initialValue={product?.barcode ?? feedback.barcode ?? ''}/>
      <label className="grid gap-2 text-sm">العلامة التجارية<input name="brand" defaultValue={product?.brand ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">الوصف<textarea name="description" defaultValue={product?.description ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">القسم<select name="category_id" defaultValue={product?.category_id ?? ''} className="rounded-xl border border-stone-200 px-3 py-3"><option value="">بدون تصنيف</option>{categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm">الحد الأدنى للطلب<input required type="number" min="1" name="min_order_qty" defaultValue={product?.min_order_qty ?? 1} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={product?.active ?? false} /> نشر المنتج</label>
      <button className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ المنتج</button>
    </form>{product?.id && <ProductImageManager productId={product.id} initialImages={images ?? []}/>}</PageFrame>;
  }
  if (path === 'categories/new' || (segments[0] === 'categories' && segments.length === 2 && path !== 'categories/new')) {
    const isNew = path === 'categories/new';
    const categoryId = isNew ? undefined : segments[1];
    if (categoryId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) notFound();
    const { data: category } = categoryId ? await supabase.from('categories').select('id,name,slug,active').eq('id', categoryId).maybeSingle() : { data: null };
    if (categoryId && !category) notFound();
    return <PageFrame title={isNew ? 'إضافة تصنيف' : 'تعديل القسم'} description="يحفظ النموذج مباشرة في جدول categories بعد التحقق من دور الموظف.">{feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'validation' ? 'راجع اسم القسم والرابط المختصر.' : 'تعذر حفظ القسم؛ تحقق من أن الرابط المختصر غير مستخدم.'}</p>}<form action={saveCategory} className="grid max-w-xl gap-4 rounded-2xl border border-stone-200 bg-white p-6">{category?.id && <input type="hidden" name="id" value={category.id} />}<label className="grid gap-2 text-sm">اسم القسم<input required name="name" defaultValue={category?.name} className="rounded-xl border border-stone-200 px-3 py-3" /></label><label className="grid gap-2 text-sm">الرابط المختصر (slug)<input required name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={category?.slug} className="rounded-xl border border-stone-200 px-3 py-3" /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={category?.active ?? true} /> نشر القسم</label><button className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ القسم</button></form></PageFrame>;
  }
  if (segments.length === 2 && ['orders', 'customers', 'purchases'].includes(segments[0])) {
    if (segments[0] === 'purchases') return <PageFrame title="تفاصيل المشتريات" description="سجل مشتريات الموردين."><EmptyState title="وحدة المشتريات غير موجودة في قاعدة البيانات" detail="المخطط الحالي لا يحتوي جداول الموردين أو أوامر الشراء؛ لم أضع بيانات تخمينية." /></PageFrame>;
    const recordId = segments[1];
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordId)) notFound();
    if (segments[0] === 'customers') {
      const { data: customer, error } = await supabase.from('business_accounts').select('id,business_name,business_type,status,tier_id,city,address,created_at').eq('id', recordId).maybeSingle();
      if (error) return <PageFrame title="تفاصيل التاجر" description="بيانات حساب التاجر."><EmptyState title="تعذر تحميل التاجر" detail="تحقق من صلاحيات الموظف وسياسة RLS." /></PageFrame>;
      if (!customer) notFound();
      return <PageFrame title={customer.business_name} description="بيانات حساب النشاط التجاري من Supabase."><dl className="grid max-w-2xl gap-3 rounded-2xl border border-stone-200 bg-white p-6 text-sm">{Object.entries(customer).map(([field, value]) => <div key={field}><dt className="text-stone-500">{field}</dt><dd>{value == null ? '—' : String(value)}</dd></div>)}</dl></PageFrame>;
    }
    const { data: order, error } = await supabase.from('orders').select('id,order_number,business_account_id,status,currency,subtotal,total,created_at,notes').eq('id', recordId).maybeSingle();
    if (error) return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الطلب" detail="تحقق من صلاحية الموظف وسياسة RLS." /></PageFrame>;
    if (!order) notFound();
    const { data: items } = await supabase.from('order_items').select('id,sku_snapshot,name_snapshot,quantity,unit_price,line_total').eq('order_id', order.id);
    return <PageFrame title={`الطلب #${order.order_number}`} description={`الحالة: ${order.status} · ${new Date(order.created_at).toLocaleDateString('ar-EG')}`}><div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">الإجمالي</th></tr></thead><tbody>{items?.map((item) => <tr key={item.id} className="border-t"><td className="px-4 py-3">{item.name_snapshot}</td><td className="px-4 py-3">{item.sku_snapshot}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{item.line_total} {order.currency}</td></tr>)}</tbody></table></div></PageFrame>;
  }
  if (!config) return <PageFrame title={path} description="وحدة ERP لم يكتمل مخطط بياناتها."><EmptyState title="الوحدة غير مرتبطة بمخطط قاعدة البيانات" detail="لا يوجد جدول أو سير عمل لهذه الوحدة في migration 0001. لم أعرض بيانات تجريبية ولم أنفذ كتابة غير مدعومة." /></PageFrame>;
  let query = supabase.from(config.table!).select(config.select!).order(config.sort ?? 'created_at', { ascending: false }).limit(100);
  if (path === 'customer-approvals') query = query.in('status', ['new', 'under_review']);
  if (path === 'payment-reviews') query = query.in('status', ['pending', 'under_review']);
  const { data, error } = await query;
  return <PageFrame title={config.title} description={`بيانات فعلية مقروءة من جدول ${config.table} في Supabase.`}>{feedback.success && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ السجل.</p>}{(path === 'products' || path === 'categories') && <div className="mb-4"><Link href={`/admin/${path}/new`} className="inline-flex rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">إضافة {path === 'products' ? 'منتج' : 'تصنيف'}</Link></div>}{error ? <EmptyState title="فشل استعلام قاعدة البيانات" detail={`تعذرت قراءة ${config.table}. تحقق من أعمدة الجدول ومنح Data API وسياسة RLS.`} /> : data?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr>{Object.keys(data[0]).map((key) => <th key={key} className="whitespace-nowrap px-4 py-3">{key}</th>)}</tr></thead><tbody>{data.map((row, index) => { const record = row as unknown as Record<string, unknown>; const imageUrl = typeof record.storage_path === 'string' ? productImageUrl(record.storage_path) : null; return <tr key={String(record.id ?? index)} className="border-t border-stone-100">{Object.values(record).map((value, cellIndex) => <td key={cellIndex} className="max-w-64 truncate px-4 py-3">{cellIndex === 0 && path === 'products' ? <Link href={`/admin/products/${String(value)}`} className="inline-flex items-center gap-2 text-[#8b7010] underline">{imageUrl && <Image src={imageUrl} alt="" width={36} height={36} unoptimized className="h-9 w-9 rounded object-cover"/>}{String(value)}</Link> : cellIndex === 0 && path === 'categories' ? <Link href={`/admin/categories/${String(value)}`} className="text-[#8b7010] underline">{String(value)}</Link> : value == null ? '—' : String(value)}</td>)}</tr>; })}</tbody></table></div> : <EmptyState title="لا توجد سجلات" detail={`تمت قراءة ${config.table} بنجاح، ولا توجد سجلات ظاهرة لهذا الدور.`} />}</PageFrame>;
}
