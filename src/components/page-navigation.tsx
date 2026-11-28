'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ArrowRight, ChevronLeft } from 'lucide-react';

const HISTORY_KEY = 'dream-admin-route-history-v1';
const labels: Record<string, string> = {
  products: 'المنتجات', new: 'إضافة', categories: 'الأقسام', brands: 'العلامات التجارية', pricing: 'الأسعار',
  customers: 'العملاء', 'customer-approvals': 'اعتماد التجار', orders: 'الطلبات', payments: 'المدفوعات',
  inventory: 'المخزون', warehouses: 'المخازن', branches: 'الفروع', 'audit-logs': 'سجل العمليات', dashboard: 'لوحة الإدارة',
};

function displaySegment(segment: string) {
  if (labels[segment]) return labels[segment];
  if (/^[0-9a-f-]{30,}$/i.test(segment)) return 'تفاصيل';
  try { return decodeURIComponent(segment); } catch { return segment; }
}

function readHistory() {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.startsWith('/admin')) : [];
  } catch { return []; }
}

export function PageNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = pathname.startsWith('/admin');

  useEffect(() => {
    if (!isAdmin) return;
    const history = readHistory();
    if (history.at(-1) !== pathname) history.push(pathname);
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-40))); } catch { /* Navigation falls back to /admin. */ }
  }, [isAdmin, pathname]);

  if (!isAdmin) return <Link href="/" className="mb-7 inline-flex items-center gap-2 text-xs text-stone-500"><ArrowRight className="h-4 w-4"/> الرئيسية</Link>;
  const segments = pathname.split('/').filter(Boolean).slice(1);
  function goBack() {
    const history = readHistory();
    if (history.at(-1) === pathname) history.pop();
    const target = history.at(-1) ?? '/admin';
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch { /* The fallback target is safe and local. */ }
    router.push(target);
  }
  return <nav aria-label="مسار لوحة الإدارة" className="mb-7 flex flex-wrap items-center gap-2 text-xs text-stone-500">
    <button type="button" onClick={goBack} className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 hover:border-[#d8bc53]"><ArrowRight className="h-4 w-4"/> رجوع</button>
    <Link href="/admin" className="font-medium text-[#735e12]">لوحة الإدارة</Link>
    {segments.map((segment, index) => {
      const href = `/admin/${segments.slice(0, index + 1).join('/')}`;
      const label = displaySegment(segment);
      return <span key={href} className="inline-flex items-center gap-2"><ChevronLeft className="h-3.5 w-3.5"/><Link href={href} aria-current={index === segments.length - 1 ? 'page' : undefined} className={index === segments.length - 1 ? 'font-medium text-stone-800' : 'hover:text-stone-800'}>{label}</Link></span>;
    })}
  </nav>;
}
