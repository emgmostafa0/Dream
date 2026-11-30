import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Truck, UserRound, PackageSearch, Headphones } from 'lucide-react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AuthNavigation } from '@/components/auth-navigation';
import { productImageUrl, storefrontImageUrl } from '@/lib/storefront/images';
import { StorefrontSearch } from '@/components/storefront-search';
import { AddToCartButton, CartHeaderLink } from '@/components/cart';
import { formatMoney } from '@/lib/supabase/data';
import { StorefrontWelcome } from '@/components/storefront-welcome';
import { StorefrontBannerSlider } from '@/components/storefront-banner-slider';
import { connection } from 'next/server';

export const instant = false;

export default async function Home() {
  await connection();
  const supabase = await createSupabaseServerClient();
  const [{ data: categories }, { data: products }] = supabase ? await Promise.all([
    supabase.from('categories').select('id,name,slug,parent_id,image_path,sort_order').eq('active', true).order('sort_order').order('name').limit(80),
    supabase.from('products').select('id,sku,name,brand,min_order_qty,public_price,product_images(storage_path,alt_text,sort_order)').eq('active', true).order('created_at', { ascending: false }).limit(8),
  ]) : [{ data: null }, { data: null }];
  let bannerSlides: { id: string; storage_path: string; mobile_storage_path: string | null; title: string | null; description: string | null; href: string | null }[] = [];
  if (supabase) {
    const { data: campaigns, error } = await supabase.from('storefront_banners').select('id,title,subtitle,sort_order,storefront_banner_images!inner(id,storage_path,mobile_storage_path,title,description,href,sort_order)').eq('active', true).eq('storefront_banner_images.active', true).order('sort_order').order('sort_order', { referencedTable: 'storefront_banner_images' }).limit(20);
    if (!error && campaigns) {
      bannerSlides = campaigns.flatMap((banner) => (banner.storefront_banner_images ?? []).map((slide) => ({ ...slide, title: slide.title || banner.title, description: slide.description || banner.subtitle }))).slice(0, 20);
    } else if (error?.code === 'PGRST205' || error?.code === '42P01') {
      const { data: legacyBanners } = await supabase.from('storefront_banners').select('id,title,subtitle,href,storage_path').eq('active', true).order('sort_order').limit(20);
      bannerSlides = (legacyBanners ?? []).map((banner) => ({ id: banner.id, storage_path: banner.storage_path, mobile_storage_path: null, title: banner.title, description: banner.subtitle, href: banner.href }));
    }
  }
  const topCategories = categories?.filter((category) => !category.parent_id).slice(0, 16) ?? [];
  return <main id="dream-storefront-main" tabIndex={-1} dir="rtl" className="min-h-screen bg-[#f7f7f5] pb-20 text-[#191813] outline-none sm:pb-0">
    <StorefrontWelcome/>
    <div id="dream-storefront-content">
    <div className="bg-[#17160f] px-4 py-2 text-center text-xs text-[#f4ce43]">DREAM · شريكك في تجارة إكسسوارات المحمول بالجملة</div>
    <header className="sticky top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 lg:flex-nowrap lg:px-7">
        <Link href="/" aria-label="DREAM الصفحة الرئيسية" className="flex shrink-0 items-center gap-2"><Image src="/dream-logo.png" alt="شعار DREAM" width={86} height={58} className="h-[48px] w-[72px] object-contain" priority/><span className="hidden text-xs font-semibold tracking-wide text-stone-700 md:block">WHOLESALE</span></Link>
        <Link href="/categories" className="hidden shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-700 hover:bg-stone-100 md:flex"><PackageSearch className="h-4 w-4 text-[#96790f]"/><span>تصفح الأقسام</span></Link>
        <StorefrontSearch/>
        <div className="mr-auto flex items-center gap-1 sm:gap-2"><Link href="/account/orders" aria-label="طلباتي" className="hidden rounded-full p-2 text-stone-700 hover:bg-stone-100 sm:block"><Truck className="h-5 w-5"/></Link><CartHeaderLink/><Link href="/account/profile" aria-label="الملف الشخصي" className="rounded-full p-2 text-stone-700 hover:bg-stone-100"><UserRound className="h-5 w-5"/></Link><AuthNavigation compact/></div>
      </div>
      <nav aria-label="الأقسام" className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto border-t border-stone-100 px-4 py-2 text-sm lg:px-7">{topCategories.map((category) => <Link key={category.id} href={`/categories/${category.slug}`} className="shrink-0 rounded-full px-3 py-1.5 text-stone-700 hover:bg-[#f8f1cf] hover:text-stone-950">{category.name}</Link>)}<Link href="/products" className="shrink-0 rounded-full px-3 py-1.5 font-semibold text-[#80680d]">كل المنتجات <ArrowLeft className="mr-1 inline h-3.5 w-3.5"/></Link></nav>
    </header>

    {bannerSlides.length ? <StorefrontBannerSlider slides={bannerSlides}/> : null}


    {topCategories.length ? <section className="mx-auto max-w-[1440px] px-4 py-8 lg:px-7"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-semibold tracking-wider text-[#9a7a0e]">تصفح سريع</p><h2 className="mt-1 text-xl font-bold">الأقسام المتاحة</h2></div><Link href="/categories" className="text-sm text-stone-500">كل الأقسام <ArrowLeft className="mr-1 inline h-4 w-4"/></Link></div><div className="flex snap-x gap-3 overflow-x-auto pb-2">{topCategories.map((category) => { const categoryImage = storefrontImageUrl(category.image_path ?? ''); return <Link key={category.id} href={`/categories/${category.slug}`} className="flex min-w-36 snap-start flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-5 text-center text-sm font-semibold shadow-sm transition hover:-translate-y-0.5 hover:border-[#d8bc53] hover:shadow-md">{categoryImage ? <span className="relative h-14 w-14 overflow-hidden rounded-xl"><Image src={categoryImage} alt="" fill unoptimized sizes="56px" className="object-cover"/></span> : <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f8f1cf] text-[#8b7010]"><PackageSearch className="h-6 w-6"/></span>}{category.name}</Link>; })}</div></section> : null}

    <section className="border-y border-stone-200 bg-white"><div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-7"><div className="mb-5 flex items-end justify-between"><div><p className="text-xs font-semibold tracking-wider text-[#9a7a0e]">من الكتالوج المنشور</p><h2 className="mt-1 text-xl font-bold">أحدث المنتجات</h2></div><Link href="/products" className="text-sm font-medium text-[#80680d]">عرض الكتالوج <ArrowLeft className="mr-1 inline h-4 w-4"/></Link></div>
      {products?.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => { const image = [...(product.product_images ?? [])].sort((a,b)=>a.sort_order-b.sort_order)[0]; const url = image ? productImageUrl(image.storage_path) : null; const shownPrice = product.public_price; return <article key={product.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:-translate-y-0.5 hover:shadow-lg"><Link href={`/products/${product.id}`} className="relative block aspect-[4/3] bg-stone-50">{url ? <Image src={url} alt={image.alt_text || product.name} fill unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="object-contain p-4"/> : <div className="flex h-full items-center justify-center text-xs text-stone-400">لا توجد صورة منشورة</div>}</Link><div className="p-4"><p className="text-[11px] text-stone-400">SKU · {product.sku}</p><Link href={`/products/${product.id}`}><h3 className="mt-2 line-clamp-2 min-h-12 font-semibold">{product.name}</h3></Link>{product.brand && <p className="mt-1 text-xs text-stone-500">{product.brand}</p>}<div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500"><span>الحد الأدنى {product.min_order_qty}</span><span>{formatMoney(shownPrice) ?? 'السعر غير محدد'}</span></div><div className="mt-3 flex items-center justify-between gap-2"><Link href={`/products/${product.id}`} className="text-xs font-semibold hover:text-[#80680d]">تفاصيل المنتج</Link><AddToCartButton product={{ id: product.id, sku: product.sku, name: product.name, minOrder: product.min_order_qty }}/></div></div></article>;})}</div> : <div className="rounded-2xl border border-dashed border-stone-300 px-6 py-12 text-center"><PackageSearch className="mx-auto h-8 w-8 text-[#9a7a0e]"/><p className="mt-3 font-semibold">لا توجد منتجات نشطة منشورة حاليًا</p><p className="mt-1 text-sm text-stone-500">ستظهر المنتجات هنا بعد نشرها من لوحة DREAM.</p></div>}
    </div></section>

    <section className="mx-auto max-w-[1440px] px-4 py-8 lg:px-7"><div className="grid gap-3 sm:grid-cols-3"><div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4"><ShieldCheck className="h-6 w-6 text-[#9a7a0e]"/><div><p className="text-sm font-semibold">سعر واضح لكل منتج</p><p className="mt-1 text-xs text-stone-500">يظهر بجانب المنتج ويُستخدم في الطلب</p></div></div><div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4"><Truck className="h-6 w-6 text-[#9a7a0e]"/><div><p className="text-sm font-semibold">طلبات جملة منظمة</p><p className="mt-1 text-xs text-stone-500">تابع طلبات نشاطك من حسابك</p></div></div><div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4"><Headphones className="h-6 w-6 text-[#9a7a0e]"/><div><p className="text-sm font-semibold">فريق DREAM معك</p><p className="mt-1 text-xs text-stone-500">للاستفسارات والتسجيل التجاري</p></div></div></div></section>

    <footer className="bg-[#17160f] text-stone-300"><div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-9 sm:grid-cols-2 lg:grid-cols-4 lg:px-7"><div><Image src="/dream-logo.png" alt="DREAM" width={110} height={70} className="h-16 w-24 object-contain"/><p className="mt-3 text-xs leading-6 text-stone-400">DREAM لاستيراد إكسسوارات المحمول<br/>توريد بالجملة للتجار والموزعين.</p></div><div><h3 className="text-sm font-semibold text-white">تسوق</h3><div className="mt-4 grid gap-3 text-xs text-stone-400"><Link href="/products">جميع المنتجات</Link><Link href="/categories">الأقسام</Link><Link href="/products">الأسعار بجانب المنتجات</Link></div></div><div><h3 className="text-sm font-semibold text-white">خدمة العملاء</h3><div className="mt-4 grid gap-3 text-xs text-stone-400"><Link href="/contact">اتصل بنا</Link><Link href="/faq">الأسئلة الشائعة</Link><Link href="/wholesale-policy">سياسة البيع بالجملة</Link></div></div><div><h3 className="text-sm font-semibold text-white">حسابك</h3><p className="mt-3 text-xs leading-6 text-stone-400">أنشئ حسابك وابدأ استخدام خدمات DREAM مباشرة.</p><Link href="/account/profile" className="mt-3 inline-flex text-xs text-[#e8c638]">حسابي <ArrowLeft className="mr-1 h-4 w-4"/></Link></div></div><div className="border-t border-white/10 px-5 py-4 text-center text-[10px] text-stone-500">© 2026 DREAM Mobile Accessories Import. جميع الحقوق محفوظة.</div></footer>
    </div>
  </main>;
}
