import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;

export default async function CategoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="القسم" description="منتجات القسم."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
  let categoryQuery = supabase.from('categories').select('id,name,slug').eq('active', true);
  categoryQuery = isUuid ? categoryQuery.eq('id', id) : categoryQuery.eq('slug', id.slice(0, 100));
  const { data: category, error } = await categoryQuery.maybeSingle();
  if (error) return <PageFrame title="القسم" description="منتجات القسم."><EmptyState title="تعذر تحميل القسم" detail="تحقق من الاتصال وسياسة RLS." /></PageFrame>;
  if (!category) notFound();
  const { data: products, error: productsError } = await supabase.from('products').select('id,sku,name,brand,min_order_qty').eq('active', true).eq('category_id', category.id).order('name').limit(100);
  return <PageFrame title={category.name} description="المنتجات المنشورة ضمن هذا القسم.">{productsError ? <EmptyState title="تعذر تحميل المنتجات" detail="تحقق من سياسات القراءة لجدول products." /> : products?.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => <Link key={product.id} href={`/products/${product.id}`} className="rounded-2xl border border-stone-200 bg-white p-5 hover:border-[#d8bc53]"><p className="text-xs text-stone-400">SKU · {product.sku}</p><h2 className="mt-2 font-semibold">{product.name}</h2><p className="mt-2 text-xs text-stone-500">{product.brand || 'DREAM'} · الحد الأدنى {product.min_order_qty}</p></Link>)}</div> : <EmptyState title="لا توجد منتجات نشطة" detail="لا توجد منتجات منشورة في هذا القسم حالياً." />}</PageFrame>;
}
