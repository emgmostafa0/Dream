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
import { CategoryImageManager } from '@/components/admin/category-image-manager';
import { auditActionLabel, auditDetailsLabel } from '@/lib/audit-log';
import { ProductDeleteButton } from '@/components/admin/product-delete-button';
import { updateOrderStatus } from '@/app/admin/checkout-settings/actions';
import { displayOrderEventNote, orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from '@/lib/orders/labels';
import { formatMoney } from '@/lib/supabase/data';
import { adminFieldLabel, adminFieldValue } from '@/lib/admin/display';

export const instant = false;

const modules: Record<string, { title: string; table?: string; select?: string; sort?: string }> = {
  products: { title: 'المنتجات', table: 'products', select: 'id,sku,name,brand,active,min_order_qty,created_at' },
  categories: { title: 'الأقسام', table: 'categories', select: 'id,name,slug,active,created_at' },
  brands: { title: 'العلامات التجارية', table: 'products', select: 'id,brand,sku,name,active,created_at' },
  customers: { title: 'العملاء', table: 'business_accounts', select: 'id,business_name,business_type,tier_id,city,created_at' },
  orders: { title: 'الطلبات', table: 'orders', select: 'id,order_number,business_account_id,status,total,currency,created_at' },
  payments: { title: 'المدفوعات', table: 'payments', select: 'id,order_id,amount,method,status,reviewed_at,created_at' },
  'payment-reviews': { title: 'مراجعة المدفوعات', table: 'payments', select: 'id,order_id,amount,method,status,reviewed_at,created_at' },
  inventory: { title: 'المخزون', table: 'inventory_balances', select: 'warehouse_id,product_id,quantity,updated_at', sort: 'updated_at' },
  warehouses: { title: 'المخازن', table: 'warehouses', select: 'id,branch_id,name,active,created_at' },
  branches: { title: 'الفروع', table: 'branches', select: 'id,name,address,active,created_at' },
  'audit-logs': { title: 'سجل التدقيق', table: 'audit_log', select: 'id,actor_id,action,entity_type,entity_id,details,created_at' },
};
const reserved = new Set(['dashboard', 'products/new', 'brands', 'stock-transfers', 'stock-counts', 'barcodes', 'suppliers', 'purchases', 'sales', 'invoices', 'returns', 'employees', 'roles', 'permissions', 'cashboxes', 'expenses', 'accounts', 'reports', 'notifications', 'settings']);
const pageRoles: Record<string, string[]> = {
  products: ['owner', 'admin', 'warehouse'], 'products/new': ['owner', 'admin', 'warehouse'],
  categories: ['owner', 'admin'], brands: ['owner', 'admin', 'warehouse'],
  customers: ['owner', 'admin', 'sales', 'support'],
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
  if (!supabase) return <PageFrame title={config?.title ?? 'الإدارة'} description="إدارة بيانات النظام."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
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
      productId ? supabase.from('products').select('id,sku,barcode,name,name_en,brand,description,category_id,min_order_qty,public_price,featured,active').eq('id', productId).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from('categories').select('id,name,parent_id').eq('active', true).order('name'),
      productId ? supabase.from('product_images').select('id,storage_path,alt_text,sort_order').eq('product_id', productId).order('sort_order') : Promise.resolve({ data: [] }),
    ]);
    if (productId && !product) notFound();
    return <PageFrame title={isNew ? 'إضافة منتج' : 'تعديل المنتج'} description="الاسم والسعر والصور كلها مرتبطة ببيانات المنتج نفسه.">{feedback.success && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ المنتج.</p>}{feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'validation' ? 'راجع بيانات المنتج المدخلة.' : feedback.error === 'price-required' ? 'أدخل سعر المنتج قبل نشره.' : feedback.error === 'barcode-duplicate' ? 'هذا الباركود مرتبط بالفعل بمنتج آخر.' : feedback.error === 'barcode-check' ? 'تعذر التحقق من تكرار الباركود. حاول مرة أخرى.' : 'تعذر حفظ المنتج؛ تحقق من SKU والصلاحيات والاتصال.'}</p>}<form action={saveProduct} className="grid max-w-2xl gap-4 rounded-2xl border border-stone-200 bg-white p-6">
      {product?.id && <input type="hidden" name="id" value={product.id} />}
      <label className="grid gap-2 text-sm">SKU<input required name="sku" defaultValue={product?.sku} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">اسم المنتج<input required name="name" defaultValue={product?.name} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <ProductBarcodeField initialValue={product?.barcode ?? feedback.barcode ?? ''}/>
      <label className="grid gap-2 text-sm">اسم المنتج بالإنجليزية<input name="name_en" defaultValue={product?.name_en ?? ''} dir="ltr" className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">العلامة التجارية<input name="brand" defaultValue={product?.brand ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">الوصف<textarea name="description" defaultValue={product?.description ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">القسم<select name="category_id" defaultValue={product?.category_id ?? ''} className="rounded-xl border border-stone-200 px-3 py-3"><option value="">بدون تصنيف</option>{categories?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm">الحد الأدنى للطلب<input required type="number" min="1" name="min_order_qty" defaultValue={product?.min_order_qty ?? 1} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
      <label className="grid gap-2 text-sm">سعر المنتج<input type="number" min="0" step="0.01" name="public_price" defaultValue={product?.public_price ?? ''} className="rounded-xl border border-stone-200 px-3 py-3" /><span className="text-xs text-stone-500">يظهر هذا السعر بجانب المنتج في المتجر ويُستخدم في الطلبات.</span></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> نشر المنتج</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={product?.featured ?? false} /> منتج مميز</label>
      <button className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ المنتج</button>
    </form>{isNew && <p className="mt-3 max-w-2xl rounded-xl bg-stone-50 p-4 text-sm text-stone-600">بعد حفظ المنتج ستنتقل إلى صفحة تعديله، ومنها ترفع الصور وترتبها وتحذفها.</p>}{product?.id && <ProductImageManager productId={product.id} initialImages={images ?? []} />}{product?.id && ['super_admin', 'owner', 'admin'].includes(profile.role) && <ProductDeleteButton productId={product.id} />}</PageFrame>;
  }
  if (path === 'categories/new' || (segments[0] === 'categories' && segments.length === 2 && path !== 'categories/new')) {
    const isNew = path === 'categories/new';
    const categoryId = isNew ? undefined : segments[1];
    if (categoryId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryId)) notFound();
    const [{ data: category }, { data: categoryOptions }] = await Promise.all([
      categoryId ? supabase.from('categories').select('id,name,name_en,parent_id,sort_order,active,image_path').eq('id', categoryId).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from('categories').select('id,name,parent_id').order('name'),
    ]);
    if (categoryId && !category) notFound();
    return <PageFrame title={isNew ? 'إضافة قسم' : 'تعديل القسم'} description="إدارة بيانات القسم وظهوره وربطه بالقسم الرئيسي.">
      {feedback.success && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ القسم.</p>}
      {feedback.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{feedback.error === 'tree' ? 'لا يمكن ربط القسم بنفسه أو بأحد أقسامه الفرعية.' : feedback.error === 'validation' ? 'راجع البيانات المدخلة.' : 'تعذر حفظ القسم. تحقق من الرابط والصلاحيات.'}</p>}
      <form action={saveCategory} className="grid max-w-2xl gap-4 rounded-2xl border border-stone-200 bg-white p-6">
        {category?.id && <input type="hidden" name="id" value={category.id} />}
        <label className="grid gap-2 text-sm">اسم القسم بالعربية<input required name="name" defaultValue={category?.name} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
        <label className="grid gap-2 text-sm">اسم القسم بالإنجليزية<input name="name_en" defaultValue={category?.name_en ?? ''} dir="ltr" className="rounded-xl border border-stone-200 px-3 py-3" /></label>
        <label className="grid gap-2 text-sm">القسم الرئيسي<select name="parent_id" defaultValue={category?.parent_id ?? ''} className="rounded-xl border border-stone-200 px-3 py-3"><option value="">قسم رئيسي</option>{categoryOptions?.filter((row) => row.id !== categoryId).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label className="grid gap-2 text-sm">ترتيب الظهور<input name="sort_order" type="number" min="0" max="100000" defaultValue={category?.sort_order ?? 0} className="rounded-xl border border-stone-200 px-3 py-3" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={category?.active ?? true} /> نشر القسم</label>
        <button className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ القسم</button>
      </form>
      {category?.id && <CategoryImageManager categoryId={category.id} imagePath={category.image_path ?? null}/>}
    </PageFrame>;
  }  if (segments.length === 2 && ['orders', 'customers', 'purchases'].includes(segments[0])) {
    if (segments[0] === 'purchases') return <PageFrame title="تفاصيل المشتريات" description="سجل مشتريات الموردين."><EmptyState title="وحدة المشتريات غير موجودة في قاعدة البيانات" detail="المخطط الحالي لا يحتوي جداول الموردين أو أوامر الشراء؛ لم أضع بيانات تخمينية." /></PageFrame>;
    const recordId = segments[1];
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordId)) notFound();
    if (segments[0] === 'customers') {
      const { data: customer, error } = await supabase.from('business_accounts').select('id,business_name,business_type,tier_id,city,address,created_at').eq('id', recordId).maybeSingle();
      if (error) return <PageFrame title="تفاصيل العميل" description="بيانات حساب العميل."><EmptyState title="تعذر تحميل العميل" detail="تحقق من صلاحية الحساب واتصاله بالنظام." /></PageFrame>;
      if (!customer) notFound();
      return <PageFrame title={customer.business_name} description="بيانات حساب النشاط التجاري."><dl className="grid max-w-2xl gap-3 rounded-2xl border border-stone-200 bg-white p-6 text-sm">{Object.entries(customer).filter(([field]) => field !== 'id').map(([field, value]) => <div key={field}><dt className="text-stone-500">{adminFieldLabel(field)}</dt><dd>{adminFieldValue(field, value)}</dd></div>)}</dl></PageFrame>;
    }
    const { data: order, error } = await supabase.from('orders').select('id,order_number,business_account_id,status,currency,subtotal,discount_total,shipping_total,total,payment_method,coupon_code,created_at,notes').eq('id', recordId).maybeSingle();
    if (error) return <PageFrame title="تفاصيل الطلب" description="بيانات الطلب."><EmptyState title="تعذر تحميل الطلب" detail="تحقق من صلاحية الحساب واتصاله بالنظام." /></PageFrame>;
    if (!order) notFound();
    const [{ data: items }, { data: statusEvents }] = await Promise.all([
      supabase.from('order_items').select('id,sku_snapshot,name_snapshot,quantity,unit_price,line_total').eq('order_id', order.id),
      supabase.from('order_status_events').select('id,status,note,created_at').eq('order_id', order.id).order('created_at'),
    ]);
    const nextStatuses: Record<string, [string, string][]> = {
      new: [['pending_review','بانتظار المراجعة'],['confirmed','تأكيد الطلب'],['cancelled','إلغاء']],
      pending_review: [['confirmed','تأكيد الطلب'],['cancelled','إلغاء']],
      confirmed: [['preparing','بدء التجهيز'],['cancelled','إلغاء']],
      preparing: [['ready','جاهز للشحن']], ready: [['shipped','خرج للتوصيل']], shipped: [['completed','تم التسليم']],
    };
    const [{ data: payment }, { data: account }] = await Promise.all([
      supabase.from('payments').select('method,status,amount').eq('order_id',order.id).order('created_at',{ascending:false}).limit(1).maybeSingle(),
      supabase.from('business_accounts').select('business_name,city').eq('id',order.business_account_id).maybeSingle(),
    ]);
    return <PageFrame title={`الطلب رقم ${order.order_number}`} description={`الحالة: ${orderStatusLabels[order.status] ?? 'قيد المتابعة'} · ${new Date(order.created_at).toLocaleDateString('ar-EG')}`}>
      <div className="mb-5 grid gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2"><div><h2 className="font-semibold">العميل والتوصيل</h2><p className="mt-2 text-sm">{account?.business_name ?? '—'} · {account?.city ?? '—'}</p><p className="mt-2 text-sm">وسيلة الدفع: {paymentMethodLabels[payment?.method ?? order.payment_method ?? ''] ?? 'غير محددة'} · {paymentStatusLabels[payment?.status ?? ''] ?? 'بانتظار التسجيل'}</p></div><div className="grid gap-1 text-sm"><p>قيمة المنتجات: {formatMoney(order.subtotal)}</p><p>الخصم {order.coupon_code ? `(${order.coupon_code})` : ''}: − {formatMoney(order.discount_total)}</p><p>التوصيل: {formatMoney(order.shipping_total)}</p><p className="font-semibold">الإجمالي: {formatMoney(order.total)}</p></div></div>
      {nextStatuses[order.status]?.length ? <form action={updateOrderStatus} className="mb-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-[1fr_2fr_auto]"><input type="hidden" name="order_id" value={order.id}/><label className="grid gap-1 text-xs">المرحلة التالية<select name="status" className="rounded-xl border px-3 py-3 text-sm">{nextStatuses[order.status].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label className="grid gap-1 text-xs">ملاحظة التوصيل<input name="note" maxLength={500} placeholder="مثال: خرجت الشحنة مع المندوب" className="rounded-xl border px-3 py-3 text-sm"/></label><button className="self-end rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">تحديث المسار</button></form> : null}
      <section className="mb-5 rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">مسار الطلب والتوصيل</h2><ol className="mt-4 grid gap-3">{(statusEvents ?? []).map((event)=><li key={event.id} className="flex gap-3 text-sm"><span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#c5a51b]"/><span><strong>{orderStatusLabels[event.status] ?? 'حالة محدثة'}</strong><span className="mr-2 text-xs text-stone-500">{new Date(event.created_at).toLocaleString('ar-EG')}</span>{displayOrderEventNote(event.note, event.status) && <span className="mt-1 block text-stone-600">{displayOrderEventNote(event.note, event.status)}</span>}</span></li>)}</ol></section>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">رمز المنتج</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">سعر الوحدة</th><th className="px-4 py-3">الإجمالي</th></tr></thead><tbody>{items?.map((item) => <tr key={item.id} className="border-t"><td className="px-4 py-3">{item.name_snapshot}</td><td dir="ltr" className="px-4 py-3 text-right">{item.sku_snapshot}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{formatMoney(item.unit_price)}</td><td className="px-4 py-3">{formatMoney(item.line_total)}</td></tr>)}</tbody></table></div>
    </PageFrame>;
  }
  if (!config) return <PageFrame title={path} description="وحدة ERP لم يكتمل مخطط بياناتها."><EmptyState title="الوحدة غير مرتبطة بمخطط قاعدة البيانات" detail="لا يوجد جدول أو سير عمل لهذه الوحدة في migration 0001. لم أعرض بيانات تجريبية ولم أنفذ كتابة غير مدعومة." /></PageFrame>;
  let query = supabase.from(config.table!).select(config.select!).order(config.sort ?? 'created_at', { ascending: false }).limit(100);
  if (path === 'payment-reviews') query = query.in('status', ['pending', 'under_review']);
  const { data, error } = await query;
  if (path === 'audit-logs' && !error) return <PageFrame title="سجل العمليات" description="أحداث إدارية محفوظة بمعرفاتها الأصلية وتفاصيل معروضة بالعربية.">{data?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr>{['العملية','التفاصيل','معرّف المستخدم','التاريخ'].map((label)=><th key={label} className="whitespace-nowrap px-4 py-3">{label}</th>)}</tr></thead><tbody>{data.map((row) => { const record = row as unknown as { id: string; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; details: Record<string, unknown> | null; created_at: string }; return <tr key={record.id} className="border-t border-stone-100"><td className="px-4 py-3"><strong>{auditActionLabel(record.action)}</strong><small className="block text-stone-400">{record.entity_type} · {record.entity_id ?? '—'}</small></td><td className="max-w-lg px-4 py-3">{auditDetailsLabel(record.details)}</td><td dir="ltr" className="px-4 py-3 text-right">{record.actor_id ?? '—'}</td><td className="whitespace-nowrap px-4 py-3">{new Date(record.created_at).toLocaleString('ar-EG')}</td></tr>; })}</tbody></table></div> : <EmptyState title="لا توجد سجلات" detail="لا توجد عمليات مسجلة ظاهرة لهذا الدور."/>}</PageFrame>;
  const columnKeys = data?.[0]
    ? Object.keys(data[0]).filter((key) => key !== 'id' && key !== 'business_account_id')
    : [];
  return <PageFrame title={config.title} description={`إدارة ومتابعة ${config.title}.`}>
    {feedback.success && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ السجل.</p>}
    {(path === 'products' || path === 'categories') && <div className="mb-4"><Link href={`/admin/${path}/new`} className="inline-flex rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">إضافة {path === 'products' ? 'منتج' : 'قسم'}</Link></div>}
    {error ? <EmptyState title="تعذر تحميل البيانات" detail="تحقق من اتصال النظام وصلاحية الوصول إلى هذه الصفحة." /> : data?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr>{columnKeys.map((key) => <th key={key} className="whitespace-nowrap px-4 py-3">{adminFieldLabel(key)}</th>)}</tr></thead><tbody>{data.map((row, index) => {
      const record = row as unknown as Record<string, unknown>;
      const imageUrl = typeof record.storage_path === 'string' ? productImageUrl(record.storage_path) : null;
      return <tr key={String(record.id ?? index)} className="border-t border-stone-100">{columnKeys.map((key) => {
        const value = record[key];
        const destination = path === 'products' && key === 'sku'
          ? `/admin/products/${String(record.id)}`
          : path === 'categories' && key === 'name'
            ? `/admin/categories/${String(record.id)}`
            : path === 'customers' && key === 'business_name'
              ? `/admin/customers/${String(record.id)}`
              : path === 'orders' && key === 'order_number'
                ? `/admin/orders/${String(record.id)}`
                : null;
        return <td key={key} className="max-w-64 truncate px-4 py-3">{destination
          ? <Link href={destination} className="inline-flex items-center gap-2 text-[#8b7010] underline">{imageUrl && <Image src={imageUrl} alt="" width={36} height={36} unoptimized className="h-9 w-9 rounded object-cover"/>}{adminFieldValue(key, value)}</Link>
          : adminFieldValue(key, value)}</td>;
      })}</tr>;
    })}</tbody></table></div> : <EmptyState title="لا توجد بيانات بعد" detail="ستظهر السجلات هنا عند إضافتها إلى النظام." />}
  </PageFrame>;
}
