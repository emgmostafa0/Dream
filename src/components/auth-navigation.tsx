'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';

export function AuthNavigation({ compact = false }: { compact?: boolean }) {
  const { user, profile, isAdmin, isLoading, signOut } = useAuth();
  const router = useRouter();

  if (isLoading) return <span aria-label="جارٍ التحقق من الجلسة" className="h-9 w-20 animate-pulse rounded-full bg-stone-200/70" />;
  if (!user) return <>
    <Link href="/account" className={compact ? 'hidden sm:inline' : 'hidden rounded-full px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 sm:block'}>دخول التجار</Link>
    <Link href="/register" className={compact ? 'rounded-full bg-[#e8c638] px-3 py-2 font-semibold text-stone-900 sm:px-4' : 'rounded-full bg-[#e8c638] px-4 py-2.5 text-xs font-bold text-[#191813] shadow-sm transition hover:bg-[#f1d65b] sm:text-sm'}>إنشاء حساب</Link>
  </>;

  return <div className="flex items-center gap-2 text-xs sm:text-sm">
    <span className="hidden max-w-36 truncate text-stone-600 lg:block">{profile?.full_name || user.email}</span>
    {isAdmin && <Link href="/admin" className="rounded-full border border-[#d8bc53] px-3 py-2 text-[#735e12]">الإدارة</Link>}
    <Link href="/account/profile" className="rounded-full px-3 py-2 text-stone-700 hover:bg-stone-100">حسابي</Link>
    <button onClick={async () => { const result = await signOut(); if (!result.error) { router.replace('/'); router.refresh(); } }} className="hidden rounded-full px-3 py-2 text-stone-500 hover:bg-stone-100 sm:block">خروج</button>
  </div>;
}
