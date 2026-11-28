'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Boxes, House, Search, ShoppingBag, ShoppingBasket, UserRound } from 'lucide-react';

const CART_KEY = 'dream-wholesale-cart-v1';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { role } = useAuth();
  const [cartCount, setCartCount] = useState(0);
  useEffect(() => {
    function updateCart() {
      try {
        const data: unknown = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        setCartCount(Array.isArray(data) ? data.reduce<number>((sum, item) => sum + (Number.isInteger(item?.quantity) && item.quantity > 0 ? item.quantity : 0), 0) : 0);
      } catch { setCartCount(0); }
    }
    updateCart();
    window.addEventListener('dream-cart-updated', updateCart);
    window.addEventListener('storage', updateCart);
    return () => { window.removeEventListener('dream-cart-updated', updateCart); window.removeEventListener('storage', updateCart); };
  }, []);

  if (pathname.startsWith('/admin')) return null;
  const items = [
    { href: '/', label: 'الرئيسية', icon: House, active: pathname === '/' },
    { href: '/categories', label: 'الأقسام', icon: Boxes, active: pathname.startsWith('/categories') },
    { href: '/products', label: 'بحث', icon: Search, active: pathname.startsWith('/products') || pathname.startsWith('/search') },
    { href: '/account/orders', label: 'طلباتي', icon: ShoppingBag, active: pathname.startsWith('/account/orders') || pathname === '/orders' },
    { href: '/account', label: 'حسابي', icon: UserRound, active: pathname === '/account' || pathname.startsWith('/account/profile') },
  ];
  return <nav aria-label="التنقل الرئيسي للهاتف" className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 shadow-[0_-8px_28px_rgba(20,18,10,.08)] backdrop-blur sm:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
    {cartCount > 0 && <Link href="/cart" aria-label={`السلة، ${cartCount} منتج`} className="absolute -top-12 left-4 flex h-10 items-center gap-2 rounded-full bg-[#17160f] px-3 text-xs text-white shadow-lg"><ShoppingBasket className="h-4 w-4 text-[#e8c638]"/><span>السلة</span><span className="rounded-full bg-[#e8c638] px-1.5 py-0.5 font-bold text-stone-900">{cartCount > 99 ? '99+' : cartCount}</span></Link>}
    <ul className="mx-auto grid max-w-xl grid-cols-5 px-2 pt-2"><li className="sr-only">دور الحساب: {role ?? 'زائر'}</li>{items.map(({ href, label, icon: Icon, active }) => <li key={href}><Link href={href} aria-current={active ? 'page' : undefined} className={`relative mx-auto flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] transition ${active ? 'text-[#8b7010]' : 'text-stone-500 hover:text-stone-900'}`}><span className={`relative rounded-xl p-1.5 ${active ? 'bg-[#f8f1d7]' : ''}`}><Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8}/></span><span className={active ? 'font-semibold' : ''}>{label}</span></Link></li>)}</ul>
  </nav>;
}
