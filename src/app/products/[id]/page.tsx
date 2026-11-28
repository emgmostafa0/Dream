import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { formatMoney } from '@/lib/supabase/data';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AddToCartButton } from '@/components/cart';
import Image from 'next/image';
import { productImageUrl } from '@/lib/storefront/images';

export const instant = false;

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="تفاصيل المنتج" description="بيانات المنتج."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
  let productQuery = supabase.from('products').select('id,sku,barcode,name,name_en,description,brand,min_order_qty,category_id').eq('active', true);
  productQuery = isUuid ? productQuery.eq('id', id) : productQuery.eq('sku', id.slice(0, 100));
  const { data: product, error } = await productQuery.maybeSingle();
  if (error) return <PageFrame title="تفاصيل المنتج" description="بيانات المنتج المنشور."><EmptyState title="تعذر تحميل المنتج" detail="تحقق من الاتصال وسياسات القراءة في Supabase." /></PageFrame>;
  if (!product) notFound();
  const { data: images } = await supabase.from('product_images').select('storage_path,alt_text,sort_order').eq('product_id', product.id).order('sort_order');
  let priceText = 'السعر بعد اعتماد الحساب';
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: account } = await supabase.from('business_accounts').select('id,tier_id,status').eq('profile_id', user.id).maybeSingle();
    if (account?.status === 'approved') {
      let lists = supabase.from('price_lists').select('id').eq('active', true);
      lists = account.tier_id ? lists.or(`tier_id.eq.${account.tier_id},business_account_id.eq.${account.id}`) : lists.eq('business_account_id', account.id);
      const { data: priceLists } = await lists;
      if (priceLists?.length) {
        const now = new Date().toISOString();
        const { data: price } = await supabase.from('product_prices').select('unit_price').in('price_list_id', priceLists.map((list) => list.id)).eq('product_id', product.id).eq('active', true).lte('valid_from', now).or(`valid_until.is.null,valid_until.gt.${now}`).order('min_qty', { ascending: false }).limit(1).maybeSingle();
        if (price) priceText = formatMoney(price.unit_price) ?? priceText;
      }
    }
  }
  return <PageFrame title={product.name} description="تفاصيل المنتج المنشور من كتالوج DREAM."><div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">{images?.length ? <div className="grid content-start gap-3 sm:grid-cols-2">{images.map((image, index) => { const url = productImageUrl(image.storage_path); return url ? <div key={image.storage_path} className="relative aspect-square overflow-hidden rounded-2xl border border-stone-200 bg-white">{index === 0 && <span className="absolute right-3 top-3 z-10 rounded-full bg-[#e8c638] px-3 py-1 text-xs font-semibold">الصورة الرئيسية</span>}<Image src={url} alt={image.alt_text || product.name} fill unoptimized sizes="(max-width: 640px) 100vw, 40vw" className="object-contain p-4" /></div> : null; })}</div> : <div className="flex min-h-48 items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white text-sm text-stone-400">لا توجد صور منشورة لهذا المنتج</div>}<section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-xs text-stone-400">SKU · {product.sku}{product.barcode ? ` · ${product.barcode}` : ''}</p>{product.brand && <p className="mt-3 text-sm text-stone-500">العلامة التجارية: {product.brand}</p>}<p className="mt-5 whitespace-pre-line text-sm leading-7 text-stone-700">{product.description || 'لا يوجد وصف منشور لهذا المنتج.'}</p><div className="mt-5 border-t border-stone-100 pt-4 text-sm"><p>الحد الأدنى للطلب: {product.min_order_qty}</p><p className="mt-2 font-semibold">{priceText}</p><AddToCartButton product={{ id: product.id, sku: product.sku, name: product.name, minOrder: product.min_order_qty }} /></div></section></div></PageFrame>;
}
