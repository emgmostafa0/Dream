import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ChevronLeft } from 'lucide-react';

export function SiteHeader() {
  return <header className="border-b border-stone-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3"><Link href="/" className="flex items-center gap-2"><Image src="/dream-logo.png" alt="DREAM" width={64} height={48} className="h-12 w-14 object-contain"/><span className="text-sm font-semibold">DREAM <span className="font-normal text-stone-500">| تجارة الجملة</span></span></Link><nav className="flex items-center gap-3 text-xs text-stone-600 sm:gap-5 sm:text-sm"><Link href="/products">المنتجات</Link><Link href="/account" className="hidden sm:inline">حساب التاجر</Link><Link href="/register" className="rounded-full bg-[#e8c638] px-3 py-2 font-semibold text-stone-900 sm:px-4">التسجيل</Link></nav></div></header>;
}

export function SiteFooter() { return <footer className="mt-16 border-t border-stone-200 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-5 px-5 py-7 text-xs text-stone-500"><span>© 2026 DREAM Mobile Accessories Import</span><div className="flex gap-5"><Link href="/wholesale-policy">سياسة البيع بالجملة</Link><Link href="/contact">اتصل بنا</Link><Link href="/faq">الأسئلة الشائعة</Link></div></div></footer>; }

export function PageFrame({title,description,children}:{title:string;description:string;children:React.ReactNode}) {
  return <main dir="rtl" className="min-h-screen bg-[#faf9f6]"><SiteHeader/><section className="mx-auto min-h-[65vh] max-w-6xl px-5 py-10 sm:py-14"><Link href="/" className="mb-7 inline-flex items-center gap-2 text-xs text-stone-500"><ArrowRight className="h-4 w-4"/> الرئيسية</Link><h1 className="text-3xl font-semibold">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-7 text-stone-500">{description}</p><div className="mt-8">{children}</div></section><SiteFooter/></main>;
}

export function EmptyState({title,detail}:{title:string;detail:string}) {
  return <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f7f2df] text-[#9b7d15]"><ChevronLeft className="h-5 w-5"/></div><h2 className="mt-4 font-semibold">{title}</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-stone-500">{detail}</p></div>;
}
