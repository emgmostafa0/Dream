import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, BadgeCheck, Boxes, Building2, ChevronLeft, Headphones, PackageSearch, ShieldCheck, Truck } from 'lucide-react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AuthNavigation } from '@/components/auth-navigation';

const quickLinks = [
  { icon: Boxes, title: 'تشكيلة الجملة', detail: 'منتجات مختارة للتجار والموزعين', href: '/products' },
  { icon: BadgeCheck, title: 'أسعار حسب نشاطك', detail: 'قائمة الأسعار تظهر بعد اعتماد حسابك', href: '/register' },
  { icon: Truck, title: 'تجهيز موثوق', detail: 'متابعة واضحة من الطلب حتى التسليم', href: '/orders' },
];

export const instant = false;

export default async function Home() {
  const supabase = await createSupabaseServerClient();
  const [{ data: categories }, { data: products }] = supabase ? await Promise.all([
    supabase.from('categories').select('id,name,slug').eq('active', true).order('name').limit(8),
    supabase.from('products').select('id,sku,name,brand,min_order_qty').eq('active', true).order('created_at', { ascending: false }).limit(6),
  ]) : [{ data: null }, { data: null }];
  return (
    <main dir="rtl" className="min-h-screen bg-[#faf9f6] pb-20 text-[#191813] sm:pb-0">
      <div className="bg-[#17160f] px-5 py-2 text-center text-xs text-[#f4ce43]">منصة DREAM للتجارة بالجملة · البيع للتجار والموزعين</div>
      <header className="sticky top-0 z-20 border-b border-black/5 bg-[#faf9f6]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-3 lg:px-8">
          <Link href="/" aria-label="DREAM الصفحة الرئيسية" className="flex items-center gap-3">
            <Image src="/dream-logo.png" alt="شعار DREAM" width={76} height={60} className="h-[52px] w-[68px] object-contain" priority />
            <span className="hidden text-[10px] leading-5 text-stone-500 sm:block">لاستيراد إكسسوارات المحمول<br/><b className="font-medium tracking-wider text-stone-800">WHOLESALE · EST. DREAM</b></span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-stone-600 md:flex">
            <Link className="text-stone-950" href="/">الرئيسية</Link><Link href="/products" className="hover:text-black">المنتجات</Link><Link href="/categories" className="hover:text-black">الأقسام</Link><Link href="/about" className="hover:text-black">عن دريم</Link>
          </nav>
          <div className="flex items-center gap-2">
            <AuthNavigation />
          </div>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-[#17160f] text-white">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_28%,rgba(225,188,43,.19),transparent_34%),radial-gradient(ellipse_at_4%_100%,rgba(225,188,43,.08),transparent_38%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-7 px-5 py-14 md:grid-cols-[1.2fr_.8fr] md:py-20 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#e8c638]/30 bg-[#e8c638]/10 px-3 py-1.5 text-xs text-[#f2d45c]"><Building2 className="h-3.5 w-3.5"/> شريكك التجاري في إكسسوارات المحمول</div>
            <h1 className="text-4xl leading-[1.35] font-semibold tracking-tight sm:text-5xl lg:text-[58px]">تجارة أوضح.<br/><span className="text-[#e8c638]">توريد يعتمد عليه.</span></h1>
            <p className="mt-5 max-w-lg text-sm leading-7 text-stone-300 sm:text-base">منصة DREAM تجمع تشكيلة إكسسوارات المحمول وخدمات التوريد في مكان واحد، مع تجربة مصممة لتجار الجملة والموزعين.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="rounded-full bg-[#e8c638] px-6 py-3 text-sm font-bold text-[#17160f] transition hover:bg-[#f1d65b]">ابدأ تسجيل نشاطك <ChevronLeft className="mr-1 inline h-4 w-4"/></Link>
              <Link href="/products" className="rounded-full border border-white/20 px-6 py-3 text-sm text-white transition hover:bg-white/10">استكشف المنتجات</Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-xs text-stone-400"><span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#e8c638]"/> حسابات تجارية معتمدة</span><span className="flex items-center gap-2"><PackageSearch className="h-4 w-4 text-[#e8c638]"/> كتالوج بالجملة</span></div>
          </div>
          <div className="relative mx-auto flex aspect-square w-full max-w-[350px] items-center justify-center rounded-[2rem] border border-[#e8c638]/15 bg-gradient-to-br from-[#252218] to-[#17160f] p-8 shadow-[0_30px_100px_rgba(0,0,0,.35)] md:max-w-[390px]">
            <div className="absolute inset-5 rounded-[1.5rem] border border-white/5"/><div className="absolute right-9 top-8 h-20 w-20 rounded-full bg-[#e8c638]/10 blur-2xl"/>
            <Image src="/dream-logo.png" alt="شعار DREAM الأسد الذهبي" width={520} height={340} className="relative h-auto w-full max-w-[390px] object-contain" priority />
            <span className="absolute bottom-5 text-[10px] tracking-[.35em] text-[#d8bc53]/70">DREAM · WHOLESALE PARTNER</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8 lg:py-16">
        <div className="mb-7 flex items-end justify-between"><div><p className="text-xs font-semibold tracking-widest text-[#a58512]">تجربة مصممة لنشاطك</p><h2 className="mt-2 text-2xl font-semibold">كل احتياجات تجارتك في مسار واحد</h2></div><Link href="/about" className="hidden items-center gap-1 text-sm text-stone-500 sm:flex">تعرف على DREAM <ChevronLeft className="h-4 w-4"/></Link></div>
        <div className="grid gap-4 md:grid-cols-3">{quickLinks.map(({icon: Icon,title,detail,href},i)=><Link href={href} key={title} className="group rounded-2xl border border-stone-200/80 bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#d8bc53]/60 hover:shadow-lg hover:shadow-stone-900/5"><div className="flex items-start justify-between"><span className="rounded-xl bg-[#f7f2df] p-3 text-[#9b7d15]"><Icon className="h-5 w-5"/></span><span className="text-xs text-stone-300">0{i+1}</span></div><h3 className="mt-5 font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-stone-500">{detail}</p><span className="mt-4 inline-flex items-center text-xs font-medium text-[#9b7d15]">اكتشف المزيد <ChevronLeft className="mr-1 h-4 w-4 transition group-hover:-translate-x-1"/></span></Link>)}</div>
      </section>

      <section className="border-y border-stone-200/70 bg-white"><div className="mx-auto max-w-7xl px-5 py-10 lg:px-8"><div className="flex items-end justify-between"><div><h2 className="text-xl font-semibold">كتالوج DREAM التجاري</h2><p className="mt-2 text-sm leading-6 text-stone-500">بيانات المنتجات والأقسام المنشورة في قاعدة DREAM.</p></div><Link href="/products" className="text-sm text-[#8b7010]">كل المنتجات ←</Link></div>{categories?.length ? <div className="mt-5 flex flex-wrap gap-2">{categories.map((category) => <Link key={category.id} href={`/categories/${category.slug}`} className="rounded-full border border-stone-200 px-4 py-2 text-xs hover:border-[#d8bc53]">{category.name}</Link>)}</div> : <p className="mt-5 text-sm text-stone-400">لا توجد أقسام نشطة منشورة حالياً.</p>}{products?.length ? <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => <Link key={product.id} href={`/products/${product.id}`} className="rounded-2xl border border-stone-200 p-4 hover:border-[#d8bc53]"><p className="text-xs text-stone-400">SKU · {product.sku}</p><h3 className="mt-2 font-semibold">{product.name}</h3><p className="mt-2 text-xs text-stone-500">{product.brand || 'DREAM'} · الحد الأدنى {product.min_order_qty}</p></Link>)}</div> : <p className="mt-5 text-sm text-stone-400">لا توجد منتجات نشطة منشورة حالياً.</p>}<Link href="/register" className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-[#17160f] px-5 py-3 text-sm font-medium text-white">سجل كتاجر <ArrowLeft className="h-4 w-4"/></Link></div></section>

      <section className="mx-auto max-w-7xl px-5 py-12 lg:px-8"><div className="grid gap-6 rounded-[1.5rem] bg-[#f0ead5] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-9"><div><p className="text-xs font-semibold tracking-widest text-[#917514]">جاهز للانضمام؟</p><h2 className="mt-2 text-2xl font-semibold">لنبدأ شراكة تجارية ناجحة</h2><p className="mt-2 max-w-xl text-sm leading-6 text-stone-600">أنشئ طلب تسجيل نشاطك التجاري، وسيتمكن فريق DREAM من مراجعته قبل إتاحة الأسعار والطلب.</p></div><Link href="/register" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#e8c638] px-6 py-3 text-sm font-bold">تسجيل تاجر <ArrowLeft className="h-4 w-4"/></Link></div></section>

      <footer className="bg-[#17160f] text-stone-300"><div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:px-8"><div><Image src="/dream-logo.png" alt="DREAM" width={110} height={70} className="h-16 w-24 object-contain"/><p className="mt-3 text-xs leading-6 text-stone-400">دريم لاستيراد إكسسوارات المحمول<br/>توريد بالجملة للتجار والموزعين.</p></div><div><h3 className="text-sm font-semibold text-white">تسوق</h3><div className="mt-4 grid gap-3 text-xs text-stone-400"><Link href="/products">جميع المنتجات</Link><Link href="/categories">الأقسام</Link><Link href="/offers">العروض التجارية</Link></div></div><div><h3 className="text-sm font-semibold text-white">خدمة العملاء</h3><div className="mt-4 grid gap-3 text-xs text-stone-400"><Link href="/contact">اتصل بنا</Link><Link href="/faq">الأسئلة الشائعة</Link><Link href="/wholesale-policy">سياسة البيع بالجملة</Link></div></div><div><h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Headphones className="h-4 w-4 text-[#e8c638]"/> حساب التاجر</h3><p className="mt-3 text-xs leading-6 text-stone-400">تحتاج إلى مساعدة في التسجيل أو متابعة طلبك؟ تواصل مع فريق DREAM.</p><Link href="/account" className="mt-3 inline-flex text-xs text-[#e8c638]">دخول التجار <ArrowLeft className="mr-1 h-4 w-4"/></Link></div></div><div className="border-t border-white/10 px-5 py-4 text-center text-[10px] text-stone-500">© 2026 DREAM Mobile Accessories Import. جميع الحقوق محفوظة.</div></footer>
    </main>
  );
}
