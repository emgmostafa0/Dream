import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { productImageUrl } from '@/lib/storefront/images';
import { duplicateProduct } from '../actions';
import { ProductDeleteButton } from '@/components/admin/product-delete-button';

export const instant = false;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; brand?: string; status?: string; error?: string }> }) {
  const filters = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="المنتجات" description="إدارة قائمة المنتجات."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin/products');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin','warehouse'].includes(profile.role)) return <PageFrame title="المنتجات" description="إدارة كتالوج المنتجات."><EmptyState title="لا تملك صلاحية الوصول" detail="هذه الوحدة متاحة لفريق إدارة المنتجات."/></PageFrame>;
  const [{ data: categories }, { data: brandRows }] = await Promise.all([
    supabase.from('categories').select('id,name').order('name'),
    supabase.from('products').select('brand').not('brand','is',null).order('brand').limit(1000),
  ]);
  let query = supabase.from('products').select('id,sku,barcode,name,brand,category_id,active,featured,public_price,min_order_qty,product_images(storage_path,sort_order)').order('created_at',{ascending:false}).limit(200);
  if (filters.q?.trim()) { const term = filters.q.trim().slice(0,80).replace(/[%,()]/g,' '); query = query.or(`name.ilike.%${term}%,name_en.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%`); }
  if (filters.category) query = query.eq('category_id',filters.category);
  if (filters.brand) query = query.eq('brand',filters.brand);
  if (filters.status === 'active') query = query.eq('active',true);
  if (filters.status === 'inactive') query = query.eq('active',false);
  const { data: products, error } = await query;
  const brands = [...new Set((brandRows ?? []).map((row) => row.brand).filter((brand): brand is string => Boolean(brand)))].sort((a,b)=>a.localeCompare(b,'ar'));
  return <PageFrame title="إدارة المنتجات" description="ابحث بالاسم أو رمز المنتج أو الباركود، وصفِّ القائمة حسب القسم والعلامة والحالة.">
    {filters.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر تنفيذ العملية المطلوبة. حدّث الصفحة وتحقق من البيانات والصلاحيات.</p>}
    <div className="mb-4 flex justify-end"><Link href="/admin/products/new" className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">إضافة منتج</Link></div>
    <form className="mb-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <input name="q" defaultValue={filters.q} placeholder="الاسم أو رمز المنتج أو الباركود" className="rounded-lg border px-3 py-2 text-sm"/>
      <select name="category" defaultValue={filters.category ?? ''} className="rounded-lg border px-3 py-2 text-sm"><option value="">كل الأقسام</option>{(categories ?? []).map((category)=><option key={category.id} value={category.id}>{category.name}</option>)}</select>
      <select name="brand" defaultValue={filters.brand ?? ''} className="rounded-lg border px-3 py-2 text-sm"><option value="">كل العلامات</option>{brands.map((brand)=><option key={brand} value={brand}>{brand}</option>)}</select>
      <div className="flex gap-2"><select name="status" defaultValue={filters.status ?? ''} className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm"><option value="">كل الحالات</option><option value="active">منشور</option><option value="inactive">مسودة / مخفي</option></select><button className="rounded-lg bg-stone-900 px-4 text-sm text-white">تصفية</button></div>
    </form>
    {error ? <EmptyState title="تعذر تحميل المنتجات" detail="تحقق من اتصال قاعدة البيانات وصلاحيات الحساب."/> : products?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr>{['المنتج','رمز المنتج / الباركود','القسم','العلامة','السعر','الحالة','إجراءات'].map((label)=><th key={label} className="whitespace-nowrap px-4 py-3">{label}</th>)}</tr></thead><tbody>{products.map((product)=>{ const image=[...product.product_images].sort((a,b)=>a.sort_order-b.sort_order)[0]; const imageUrl=image?productImageUrl(image.storage_path):null; const category=(categories??[]).find((item)=>item.id===product.category_id); return <tr key={product.id} className="border-t border-stone-100"><td className="min-w-64 px-4 py-3"><Link href={`/admin/products/${product.id}`} className="flex items-center gap-3 font-medium hover:text-[#80680d]">{imageUrl?<Image src={imageUrl} alt="" width={48} height={48} unoptimized className="h-12 w-12 rounded-lg object-cover"/>:<span className="h-12 w-12 rounded-lg bg-stone-100"/>}<span>{product.name}{product.featured&&<small className="mr-2 text-amber-700">مميز</small>}</span></Link></td><td dir="ltr" className="px-4 py-3 text-right">{product.sku}<small className="block text-stone-400">{product.barcode ?? '—'}</small></td><td className="px-4 py-3">{category?.name ?? '—'}</td><td className="px-4 py-3">{product.brand ?? '—'}</td><td className="px-4 py-3">{product.public_price == null?'—':Number(product.public_price).toLocaleString('ar-EG')}</td><td className="px-4 py-3">{product.active?'منشور':'مخفي'}</td><td className="px-4 py-3"><div className="flex flex-wrap items-center gap-3"><Link href={`/admin/products/${product.id}`} className="text-[#80680d] underline">تعديل</Link><form action={duplicateProduct}><input type="hidden" name="product_id" value={product.id}/><button className="text-stone-600 underline">نسخ كمسودة</button></form>{['super_admin','owner','admin'].includes(profile.role) && <ProductDeleteButton productId={product.id} compact/>}</div></td></tr>;})}</tbody></table></div> : <EmptyState title="لا توجد منتجات مطابقة" detail="جرّب إزالة بعض الفلاتر أو أضف منتجاً جديداً."/>}
    <p className="mt-3 text-xs text-stone-500">تعرض النتائج حتى ٢٠٠ منتج لكل استعلام؛ النسخ ينشئ مسودة برمز جديد ولا ينسخ الباركود أو صور المنتج.</p>
  </PageFrame>;
}
