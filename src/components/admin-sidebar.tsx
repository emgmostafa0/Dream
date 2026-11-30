'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, BarChart3, ChevronDown, LayoutDashboard, Menu, Package, ShoppingCart, Store, Users, Warehouse, X } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { AdminSignOutButton } from '@/components/site-chrome';

const groups = [
  { title: 'الرئيسية', icon: LayoutDashboard, roles: ['owner', 'admin', 'sales', 'warehouse', 'finance', 'support'], items: [['لوحة الإدارة', '/admin']] },
  { title: 'إدارة المنتجات', icon: Package, roles: ['owner', 'admin', 'warehouse', 'finance'], items: [['المنتجات', '/admin/products'], ['إضافة منتج', '/admin/products/new'], ['الأقسام', '/admin/categories'], ['العلامات التجارية', '/admin/brands']] },
  { title: 'واجهة المتجر', icon: Package, roles: ['owner', 'admin'], items: [['بنرات المتجر', '/admin/storefront']] },
  { title: 'إدارة المبيعات', icon: ShoppingCart, roles: ['owner', 'admin', 'sales', 'finance', 'support'], items: [['نقطة البيع', '/admin/pos'], ['الفواتير', '/admin/invoices'], ['الطلبات', '/admin/orders'], ['المدفوعات', '/admin/payments'], ['إعداد الدفع والتوصيل والخصومات', '/admin/checkout-settings']] },
  { title: 'العملاء والتجار', icon: Users, roles: ['owner', 'admin', 'sales', 'support'], items: [['العملاء', '/admin/customers']] },
  { title: 'المخازن والمخزون', icon: Warehouse, roles: ['owner', 'admin', 'warehouse', 'sales'], items: [['الأرصدة المخزنية', '/admin/inventory'], ['المخازن', '/admin/warehouses'], ['الفروع', '/admin/branches']] },
  { title: 'سجل العمليات', icon: BarChart3, roles: ['owner', 'admin'], items: [['سجل العمليات', '/admin/audit-logs']] },
  { title: 'الموظفون', icon: Users, roles: ['super_admin'], items: [['إدارة الموظفين', '/admin/employees']] },
] as const;

export function AdminSidebar() {
  const pathname = usePathname();
  const { role } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const canSee = (allowed: readonly string[]) => role === 'super_admin' || allowed.includes(role ?? '');
  return <>
    <div className="mb-3 flex items-center justify-between md:hidden"><p className="text-sm font-semibold">قائمة الإدارة</p><button type="button" onClick={() => setMobileOpen((value) => !value)} aria-expanded={mobileOpen} aria-label={mobileOpen ? 'إغلاق قائمة الإدارة' : 'فتح قائمة الإدارة'} className="rounded-xl border border-stone-200 bg-white p-2">{mobileOpen ? <X className="h-5 w-5"/> : <Menu className="h-5 w-5"/>}</button></div>
    <aside className={`${mobileOpen ? 'block' : 'hidden'} mb-5 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm md:sticky md:top-4 md:mb-0 md:block md:max-h-[calc(100vh-2rem)] md:overflow-y-auto`} aria-label="التنقل الإداري">
      <Link href="/admin" onClick={() => setMobileOpen(false)} className="mb-3 flex items-center gap-2 rounded-xl bg-[#17160f] px-3 py-3 text-sm font-semibold text-white"><LayoutDashboard className="h-4 w-4 text-[#e8c638]"/> إدارة DREAM</Link>
      <nav className="grid gap-1">{groups.filter((group) => canSee(group.roles)).map((group) => {
        const visibleItems = group.items.filter(([, href]) => {
          if (role === 'super_admin') return true;
          if (href === '/admin') return true;
          if (href === '/admin/orders') return ['owner', 'admin', 'sales', 'finance', 'support'].includes(role ?? '');
          if (href === '/admin/pos') return ['owner', 'admin', 'sales'].includes(role ?? '');
          if (href === '/admin/invoices') return ['owner', 'admin', 'sales', 'finance'].includes(role ?? '');
          if (href === '/admin/customers') return ['owner', 'admin', 'sales', 'support'].includes(role ?? '');
          if (href === '/admin/payments') return ['owner', 'admin', 'finance'].includes(role ?? '');
          if (href === '/admin/checkout-settings') return ['owner', 'admin', 'finance'].includes(role ?? '');
          if (href === '/admin/inventory') return ['owner', 'admin', 'warehouse', 'sales'].includes(role ?? '');
          if (href === '/admin/products' || href === '/admin/products/new' || href === '/admin/warehouses') return ['owner', 'admin', 'warehouse'].includes(role ?? '');
          if (href === '/admin/branches') return ['owner', 'admin'].includes(role ?? '');
          if (href === '/admin/categories' || href === '/admin/brands') return ['owner', 'admin'].includes(role ?? '');
          if (href === '/admin/audit-logs') return ['owner', 'admin'].includes(role ?? '');
          if (href === '/admin/storefront') return ['owner', 'admin'].includes(role ?? '');
          return false;
        });
        const activeGroup = visibleItems.some(([, href]) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`)));
        const Icon = group.icon;
        return <details key={group.title} open={openGroups[group.title] ?? activeGroup} onToggle={(event) => { const isOpen = event.currentTarget.open; setOpenGroups((current) => ({ ...current, [group.title]: isOpen })); }} className="group rounded-xl">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden"><Icon className="h-4 w-4 text-[#9b7d15]"/><span className="flex-1">{group.title}</span><ChevronDown className="h-4 w-4 transition group-open:rotate-180"/></summary>
          <ul className="mr-4 border-r border-stone-200 py-1 pr-3">{visibleItems.map(([label, href]) => <li key={href}><Link onClick={() => setMobileOpen(false)} aria-current={pathname === href ? 'page' : undefined} href={href} className={`my-0.5 block rounded-lg px-3 py-2 text-xs transition ${pathname === href ? 'bg-[#f8f1d7] font-semibold text-[#735e12]' : 'text-stone-600 hover:bg-stone-50'}`}>{label}</Link></li>)}</ul>
        </details>;
      })}</nav>
      <Link href="/" onClick={() => setMobileOpen(false)} className="mt-4 flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-3 text-sm font-medium text-stone-700 transition hover:border-[#d8bc53] hover:bg-[#f8f1d7] hover:text-stone-900"><ArrowRight className="h-4 w-4 text-[#9b7d15]"/>العودة إلى المتجر<Store className="mr-auto h-4 w-4 text-stone-400"/></Link>
      <AdminSignOutButton/>
    </aside>
  </>;
}

export function AdminLayoutShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto grid max-w-[1500px] gap-4 px-4 py-4 md:grid-cols-[15rem_minmax(0,1fr)] md:px-6"><AdminSidebar/><div className="min-w-0">{children}</div></div>;
}
