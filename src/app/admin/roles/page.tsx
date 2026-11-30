import { notFound } from 'next/navigation';
import { PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { deleteRole, saveRole } from './actions';

export const instant = false;
const modules: Record<string, string> = { dashboard: 'لوحة التحكم', products: 'المنتجات', categories: 'الأقسام', orders: 'الطلبات', customers: 'العملاء والتجار', employees: 'الموظفون', branches: 'الفروع', warehouses: 'المخازن', inventory: 'المخزون', suppliers: 'الموردون', purchases: 'المشتريات', sales: 'المبيعات', invoices: 'الفواتير', accounts: 'الحسابات والخزائن', reports: 'التقارير', settings: 'الإعدادات' };

export default async function RolesPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'super_admin') notFound();
  const [{ data: roles }, { data: permissions }, { data: profiles }] = await Promise.all([
    supabase.from('access_roles').select('id,slug,name,description,protected,access_role_permissions(permission_key)').order('name'),
    supabase.from('access_permissions').select('key,module,label').order('module').order('key'),
    supabase.from('profiles').select('custom_role_id'),
  ]);
  const roleCounts = new Map<string, number>();
  for (const employee of profiles ?? []) if (employee.custom_role_id) roleCounts.set(employee.custom_role_id, (roleCounts.get(employee.custom_role_id) ?? 0) + 1);
  return <PageFrame title="الأدوار والصلاحيات" description="أنشئ أدوارًا مخصصة وحدد صلاحياتها. أدوار النظام محمية.">
    <div className="grid gap-5">
      <form action={async (formData) => { await saveRole(formData); }} className="grid gap-3 rounded-2xl border bg-white p-5 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">إنشاء دور</h2><input name="slug" required pattern="[a-z][a-z0-9_]{1,48}" placeholder="معرّف الدور مثل inventory_manager" className="rounded-lg border px-3 py-2"/><input name="name" required minLength={2} maxLength={80} placeholder="اسم الدور" className="rounded-lg border px-3 py-2"/><input name="description" placeholder="الوصف" className="rounded-lg border px-3 py-2 md:col-span-2"/><div className="grid gap-3 md:col-span-2 md:grid-cols-2">{Object.entries(modules).map(([module, label]) => <fieldset key={module} className="rounded-lg border p-3"><legend className="px-1 text-sm font-medium">{label}</legend>{(permissions ?? []).filter((permission) => permission.module === module).map((permission) => <label key={permission.key} className="flex gap-2 py-1 text-xs"><input type="checkbox" name="permission" value={permission.key}/>{permission.label}</label>)}</fieldset>)}</div><button className="rounded-full bg-[#17160f] px-5 py-3 text-sm text-white md:col-span-2">حفظ الدور</button></form>
      {(roles ?? []).map((role) => <article key={role.id} className="grid gap-3 rounded-2xl border bg-white p-5"><div><h2 className="font-semibold">{role.name} {role.protected && <span className="text-xs text-stone-500">· محمي</span>}</h2><p className="text-xs text-stone-500">{role.description} · {roleCounts.get(role.id) ?? 0} موظف</p></div><form action={async (formData) => { await saveRole(formData); }} className="grid gap-3 md:grid-cols-2"><input type="hidden" name="id" value={role.id}/><input type="hidden" name="slug" value={role.slug}/><input name="name" required defaultValue={role.name} className="rounded-lg border px-3 py-2"/><input name="description" defaultValue={role.description ?? ''} className="rounded-lg border px-3 py-2"/><div className="grid gap-2 md:col-span-2 md:grid-cols-2">{Object.entries(modules).map(([module, label]) => <fieldset key={module} className="rounded-lg border p-3"><legend className="px-1 text-sm">{label}</legend>{(permissions ?? []).filter((permission) => permission.module === module).map((permission) => <label key={permission.key} className="flex gap-2 py-1 text-xs"><input type="checkbox" name="permission" value={permission.key} defaultChecked={role.access_role_permissions.some((item) => item.permission_key === permission.key)}/>{permission.label}</label>)}</fieldset>)}</div><button disabled={role.protected} className="rounded-full border px-4 py-2 text-sm disabled:opacity-40">حفظ التعديلات</button></form>{!role.protected && <form action={async (formData) => { await deleteRole(formData); }}><input type="hidden" name="id" value={role.id}/><button className="text-sm text-rose-700">حذف الدور</button></form>}</article>)}
    </div>
  </PageFrame>;
}

