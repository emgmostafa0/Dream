'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingBasket } from 'lucide-react';
import { AuthNavigation } from '@/components/auth-navigation';
import { useAuth } from '@/components/auth-provider';

export function SiteHeader() {
  const isAdmin = usePathname().startsWith('/admin');
  if (isAdmin) return <header className="border-b border-stone-200 bg-white"><div className="mx-auto flex max-w-[1500px] items-center justify-between px-5 py-3"><Link href="/admin" className="flex items-center gap-2"><Image src="/dream-logo.png" alt="DREAM" width={64} height={48} style={{ width: 64, height: 48 }} className="object-contain"/><span className="text-sm font-semibold">DREAM <span className="font-normal text-stone-500">| لوحة الإدارة</span></span></Link><span className="hidden text-xs text-stone-500 md:block">إدارة النظام والعمليات</span></div></header>;
  return <header className="border-b border-stone-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3"><Link href="/" className="flex items-center gap-2"><Image src="/dream-logo.png" alt="DREAM" width={64} height={48} style={{ width: 64, height: 48 }} className="object-contain"/><span className="text-sm font-semibold">DREAM <span className="font-normal text-stone-500">| تجارة الجملة</span></span></Link><nav className="flex items-center gap-3 text-xs text-stone-600 sm:gap-5 sm:text-sm"><Link href="/products">المنتجات</Link><Link href="/cart" aria-label="سلة المشتريات" className="inline-flex items-center gap-1"><ShoppingBasket className="h-4 w-4"/><span className="hidden sm:inline">السلة</span></Link><AuthNavigation compact/></nav></div></header>;
}

export function SiteFooter() {
  if (usePathname().startsWith('/admin')) return null;
  return <footer className="mt-16 border-t border-stone-200 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-5 px-5 py-7 text-xs text-stone-500"><span>© 2026 DREAM Mobile Accessories Import</span><div className="flex gap-5"><Link href="/wholesale-policy">سياسة البيع بالجملة</Link><Link href="/contact">اتصل بنا</Link><Link href="/faq">الأسئلة الشائعة</Link></div></div></footer>;
}

export function AdminSignOutButton() {
  const { signOut } = useAuth();
  const router = useRouter();
  return <button type="button" onClick={async () => { const result = await signOut(); if (!result.error) { router.replace('/account'); router.refresh(); } }} className="mt-3 w-full rounded-xl border border-stone-200 px-3 py-2.5 text-xs text-stone-600 hover:bg-stone-50">تسجيل الخروج</button>;
}
