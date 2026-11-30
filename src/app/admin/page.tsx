import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isAdministrativeRole } from '@/lib/auth/roles';
import { connection } from 'next/server';

export const instant = false;

const modules = [
  ['dashboard', 'لوحة المؤشرات'], ['products', 'المنتجات'], ['categories', 'الأقسام'], ['customers', 'التجار'], ['pos', 'نقطة البيع'], ['invoices', 'فواتير المبيعات'], ['orders', 'الطلبات'], ['payments', 'المدفوعات'], ['inventory', 'المخزون'], ['warehouses', 'المخازن'], ['branches', 'الفروع'], ['audit-logs', 'سجل التدقيق'], ['brands', 'العلامات التجارية'], ['employees', 'الموظفون'],
];
const moduleRoles: Record<string, string[]> = {
  dashboard: ['owner', 'admin', 'sales', 'warehouse', 'finance', 'support'], products: ['owner', 'admin', 'warehouse'],
  categories: ['owner', 'admin'], brands: ['owner', 'admin', 'warehouse'],
  customers: ['owner', 'admin', 'sales', 'support'],
  pos: ['owner', 'admin', 'sales'], invoices: ['owner', 'admin', 'sales', 'finance'], orders: ['owner', 'admin', 'sales', 'finance', 'support'], payments: ['owner', 'admin', 'finance'],
  inventory: ['owner', 'admin', 'warehouse'], warehouses: ['owner', 'admin', 'warehouse'], branches: ['owner', 'admin'],
  'audit-logs': ['owner', 'admin'], employees: [],
};

export default async function AdminPage() {
  await connection();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إدارة دريم" description="وحدات الإدارة ومؤشراتها."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد الاتصال بقاعدة البيانات." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin');
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || !profile) return <PageFrame title="إدارة دريم" description="وحدات الإدارة ومؤشراتها."><EmptyState title="تعذر التحقق من الصلاحية" detail="تعذرت قراءة صلاحية الحساب." /></PageFrame>;
  if (!isAdministrativeRole(profile.role)) return <PageFrame title="إدارة دريم" description="وحدات الإدارة ومؤشراتها."><EmptyState title="لا تملك صلاحية الوصول" detail="هذه الصفحة مخصصة لحسابات الموظفين المصرح لها." /></PageFrame>;
  const metrics: { label: string; count: number | null; error: boolean }[] = [];
  if (['super_admin', 'owner', 'admin', 'sales', 'finance', 'support'].includes(profile.role)) {
    const { count, error: metricError } = await supabase.from('orders').select('id', { count: 'exact', head: true });
    metrics.push({ label: 'الطلبات', count, error: Boolean(metricError) });
  }
  if (['super_admin', 'owner', 'admin', 'sales', 'support'].includes(profile.role)) {
    const { count, error: metricError } = await supabase.from('business_accounts').select('id', { count: 'exact', head: true });
    metrics.push({ label: 'التجار', count, error: Boolean(metricError) });
  }
  if (['super_admin', 'owner', 'admin', 'sales', 'warehouse', 'finance', 'support'].includes(profile.role)) {
    const { count, error: metricError } = await supabase.from('products').select('id', { count: 'exact', head: true });
    metrics.push({ label: 'المنتجات', count, error: Boolean(metricError) });
  }
  if (['super_admin', 'owner', 'admin', 'finance'].includes(profile.role)) {
    const { count, error: metricError } = await supabase.from('payments').select('id', { count: 'exact', head: true });
    metrics.push({ label: 'المدفوعات', count, error: Boolean(metricError) });
  }
  const hasError = metrics.some((result) => result.error);
  const visibleModules = modules.filter(([path]) => path === 'employees' ? profile.role === 'super_admin' : moduleRoles[path].includes(profile.role));
  return <PageFrame title="إدارة دريم" description="مؤشرات مباشرة وأقسام الإدارة.">
    {hasError ? <EmptyState title="تعذر تحميل المؤشرات" detail="تعذر تحميل بعض البيانات. تحقق من اتصال النظام وصلاحية الوصول." /> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{metrics.map(({ label, count }) => <div key={label} className="rounded-2xl border border-stone-200 bg-white p-5"><p className="text-sm text-stone-500">{label}</p><p className="mt-3 text-3xl font-semibold">{count}</p></div>)}</div>}
    <h2 className="mb-4 mt-8 text-lg font-semibold">وحدات الإدارة</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visibleModules.map(([path, title]) => <Link key={path} href={path === 'dashboard' ? '/admin' : `/admin/${path}`} className="rounded-2xl border border-stone-200 bg-white p-5 font-medium hover:border-[#d8bc53]">{title}<span className="mt-2 block text-xs font-normal text-stone-500">فتح بيانات الوحدة</span></Link>)}</div>
  </PageFrame>;
}
