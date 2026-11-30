import Link from 'next/link';
import { CreditCard, House, KeyRound, PackageSearch, Store, UserRound } from 'lucide-react';

const items = [
  { href: '/account', label: 'نظرة عامة', icon: House, key: 'overview' },
  { href: '/account/profile', label: 'الملف الشخصي', icon: UserRound, key: 'profile' },
  { href: '/orders', label: 'طلباتي', icon: PackageSearch, key: 'orders' },
  { href: '/account/payments', label: 'مدفوعاتي', icon: CreditCard, key: 'payments' },
  { href: '/forgot-password', label: 'استعادة كلمة المرور', icon: KeyRound, key: 'password' },
  { href: '/', label: 'العودة للمتجر', icon: Store, key: 'store' },
] as const;

export function AccountNavigation({ active }: { active: 'overview' | 'profile' | 'orders' | 'payments' | 'password' }) {
  return <nav aria-label="أقسام الحساب" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
    {items.map(({ href, label, icon: Icon, key }) => {
      const selected = key === active;
      return <Link key={key} href={href} aria-current={selected ? 'page' : undefined} className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-xs transition sm:text-sm ${selected ? 'border-[#d8bc53] bg-[#f8f1d7] font-semibold text-[#735e12]' : 'border-stone-200 bg-white text-stone-600 hover:border-[#d8bc53] hover:text-stone-900'}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true"/>
        <span>{label}</span>
      </Link>;
    })}
  </nav>;
}
