import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AddToCartButton } from '@/components/cart';
import { formatMoney } from '@/lib/supabase/data';
import { productImageUrl, storefrontImageUrl } from '@/lib/storefront/images';

export const instant = false;

export default async function CategoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="القسم" description="منتجات القسم."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
  let categoryQuery = supabase.from('categories').select('id,name,name_en,slug,description,parent_id,image_path').eq('active', true);
  categoryQuery = isUuid ? categoryQuery.eq('id', id) : categoryQuery.eq('slug', id.slice(0, 100));
  const { data: category, error } = await categoryQuery.maybeSingle();
  if (error) return <PageFrame title="القسم" description="منتجات القسم."><EmptyState title="تعذر تحميل القسم" detail="تحقق من الاتصال وسياسة RLS." /></PageFrame>;
  if (!category) notFound();
  const [{ data: children }, { data: products, error: productsError }] = await Promise.all([
    supabase.from('categories').select('id,name,slug,image_path').eq('parent_id', category.id).eq('active', true).order('sort_order').order('name'),
    supabase.from('products').select('id,sku,name,brand,min_order_qty,public_price,product_images(storage_path,alt_text,sort_order)').eq('active', true).eq('category_id', category.id).order('name').limit(100),
  ]);
  const categoryImage = storefrontImageUrl(category.image_path ?? '');
  return <PageFrame title={category.name} description={category.description || 'المنتجات المنشورة ضمن هذا القسم.'}>
    {categoryImage && <div className="relative mb-6 aspect-[16/5] overflow-hidden rounded-2xl bg-stone-100"><Image src={categoryImage} alt={category.name} fill unoptimized className="object-cover"/></div>}
    {children?.length ? <div className="mb-6 flex flex-wrap gap-2">{children.map((child) => <Link key={child.id} href={`/categories/${encodeURIComponent(child.slug)}`} className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm">{child.image_path && <span className="relative h-6 w-6 overflow-hidden rounded-full">{storefrontImageUrl(child.image_path) && <Image src={storefrontImageUrl(child.image_path)!} alt="" fill unoptimized className="object-cover"/>}</span>}{child.name}</Link>)}</div> : null}
    {productsError ? <EmptyState title="تعذر تحميل المنتجات" detail="تحقق من سياسات القراءة لجدول products." /> : products?.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => { const image = [...(product.product_images ?? [])].sort((a,b)=>a.sort_order-b.sort_order)[0]; const imageUrl = image ? productImageUrl(image.storage_path) : null; return <article key={product.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white"><Link href={`/products/${product.id}`} className="relative block aspect-[4/3] bg-stone-50">{imageUrl ? <Image src={imageUrl} alt={image.alt_text || product.name} fill unoptimized sizes="(max-width: 640px) 100vw, 33vw" className="object-contain p-4"/> : <div className="flex h-full items-center justify-center text-xs text-stone-400">لا توجد صورة منشورة</div>}</Link><div className="p-4"><p className="text-xs text-stone-400">SKU · {product.sku}</p><Link href={`/products/${product.id}`}><h2 className="mt-2 font-semibold">{product.name}</h2></Link><p className="mt-2 text-xs text-stone-500">{product.brand || 'DREAM'} · الحد الأدنى {product.min_order_qty}</p><div className="mt-3 flex items-center justify-between border-t pt-3 text-xs text-stone-500"><span>السعر</span><span>{formatMoney(product.public_price) ?? 'السعر غير محدد'}</span></div><AddToCartButton product={{ id: product.id, sku: product.sku, name: product.name, minOrder: product.min_order_qty }}/></div></article>; })}</div> : <EmptyState title="لا توجد منتجات نشطة" detail="لا توجد منتجات منشورة في هذا القسم حاليًا." />}
  </PageFrame>;
}
