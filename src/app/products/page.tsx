import Link from 'next/link';
import { EmptyState, PageFrame } from '@/components/site';
import { formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AddToCartButton } from '@/components/cart';
import { BarcodeProductSearch } from '@/components/barcode-product-search';

export const instant = false;

type ProductSearch = { q?: string; category?: string; barcode?: string };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<ProductSearch> }) {
  const { q = '', category = '', barcode = '' } = await searchParams;
  const term = q.trim().slice(0, 80);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="كتالوج المنتجات" description="منتجات DREAM التجارية لتجار الجملة."><EmptyState title="الاتصال غير مكتمل" detail="أضف مفتاح Supabase العام إلى .env.local." /></PageFrame>;

  let query = supabase.from('products').select('id,sku,name,brand,description,min_order_qty,category_id').eq('active', true).order('name').limit(60);
  if (barcode.trim()) query = query.eq('barcode', barcode.trim().slice(0, 100));
  else if (term) {
    const escaped = term.replace(/[%,()]/g, ' ');
    query = query.or(`name.ilike.%${escaped}%,sku.ilike.%${escaped}%,barcode.ilike.%${escaped}%`);
  }
  if (category) {
    const { data: categoryRow, error: categoryError } = await supabase.from('categories').select('id').eq('slug', category).eq('active', true).maybeSingle();
    if (categoryError) return <PageFrame title="المنتجات" description="الكتالوج التجاري."><EmptyState title="تعذر تحميل القسم" detail="تعذرت قراءة القسم من Supabase." /></PageFrame>;
    if (!categoryRow) return <PageFrame title="المنتجات" description="الكتالوج التجاري."><EmptyState title="القسم غير موجود" detail="اختر تصنيفاً نشطاً من صفحة الأقسام." /></PageFrame>;
    query = query.eq('category_id', categoryRow.id);
  }
  const { data: products, error } = await query;
  if (error) return <PageFrame title="كتالوج المنتجات" description="منتجات DREAM التجارية لتجار الجملة."><EmptyState title="تعذر تحميل المنتجات" detail="تحقق من صلاحية القراءة وسياسة RLS لجدول products." /></PageFrame>;

  const prices = new Map<string, number>();
  const { data: { user } } = await supabase.auth.getUser();
  let canCreateProduct = false;
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    canCreateProduct = ['super_admin', 'owner', 'admin', 'warehouse'].includes(profile?.role ?? '');
    const { data: account } = await supabase.from('business_accounts').select('id,tier_id,status').eq('profile_id', user.id).maybeSingle();
    if (account?.status === 'approved') {
      let lists = supabase.from('price_lists').select('id').eq('active', true);
      lists = account.tier_id ? lists.or(`tier_id.eq.${account.tier_id},business_account_id.eq.${account.id}`) : lists.eq('business_account_id', account.id);
      const { data: priceLists } = await lists;
      const ids = priceLists?.map((row) => row.id) ?? [];
      if (ids.length) {
        const { data: rows } = await supabase.from('product_prices').select('product_id,unit_price,min_qty').in('price_list_id', ids).eq('active', true).lte('valid_from', new Date().toISOString()).order('min_qty', { ascending: false });
        for (const row of rows ?? []) if (!prices.has(row.product_id)) prices.set(row.product_id, Number(row.unit_price));
      }
    }
  }

  return <PageFrame title="كتالوج المنتجات" description="كتالوج DREAM المنشور. تظهر الأسعار لحسابات التجار المعتمدة فقط.">
    <BarcodeProductSearch initialTerm={barcode || term} category={category}/>
    {products?.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => <article key={product.id} className="rounded-2xl border border-stone-200 bg-white p-5"><p className="text-xs text-stone-400">SKU · {product.sku}</p><h2 className="mt-2 font-semibold">{product.name}</h2>{product.brand && <p className="mt-1 text-xs text-stone-500">{product.brand}</p>}{product.description && <p className="mt-3 line-clamp-2 text-sm leading-6 text-stone-600">{product.description}</p>}<div className="mt-4 flex justify-between border-t border-stone-100 pt-3 text-xs text-stone-500"><span>الحد الأدنى: {product.min_order_qty}</span><span>{formatMoney(prices.get(product.id)) ?? 'السعر بعد اعتماد الحساب'}</span></div><div className="flex items-center justify-between"><Link href={`/products/${product.id}`} className="mt-4 inline-block text-sm text-[#8b7010]">تفاصيل المنتج ←</Link><AddToCartButton product={{ id: product.id, sku: product.sku, name: product.name, minOrder: product.min_order_qty }} /></div></article>)}</div> : <><EmptyState title={barcode ? 'لم يتم العثور على منتج بهذا الباركود' : term ? 'لا توجد نتائج مطابقة' : 'لا توجد منتجات نشطة'} detail={term || barcode ? 'تحقق من الرمز أو جرّب بحثاً آخر.' : 'تم الاتصال بـ Supabase لكن لا توجد منتجات منشورة مطابقة.'} />{barcode && canCreateProduct && <Link href={`/admin/products/new?barcode=${encodeURIComponent(barcode)}`} className="mt-4 inline-flex rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">تسجيل منتج جديد بهذا الباركود</Link>}</>}
  </PageFrame>;
}
