import Link from 'next/link';
import { PageFrame, EmptyState } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveBranch } from './actions';

export const instant = false;

export default async function BranchesPage({ searchParams }: { searchParams: Promise<{ q?: string; error?: string; success?: string }> }) {
  const { q = '', error: actionError, success } = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الفروع" description="إدارة الفروع"><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="الفروع" description="إدارة الفروع"><EmptyState title="سجل الدخول" detail="يتطلب عرض الفروع جلسة موظف."/></PageFrame>;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin'].includes(profile.role)) return <PageFrame title="الفروع" description="إدارة الفروع"><EmptyState title="لا تملك صلاحية إدارة الفروع" detail="هذه الصفحة متاحة لمدير النظام أو الإدارة."/></PageFrame>;
  let branchQuery = supabase.from('branches').select('id,code,name,address,phone,manager_profile_id,active,created_at').order('name');
  if (q.trim()) { const term = q.trim().slice(0, 80).replace(/[%,()]/g, ' '); branchQuery = branchQuery.or(`name.ilike.%${term}%,code.ilike.%${term}%,address.ilike.%${term}%`); }
  const [{ data: branches, error }, { data: managers }, { data: warehouses }] = await Promise.all([
    branchQuery,
    supabase.from('profiles').select('id,full_name,role').in('role', ['owner','admin','sales','warehouse','finance','support']).order('full_name'),
    supabase.from('warehouses').select('id,branch_id,active'),
  ]);
  return <PageFrame title="إدارة الفروع" description="إضافة الفروع وتعديل بياناتها وتعيين مسؤول. عُطّل الفرع بدل حذفه للحفاظ على السجلات التاريخية.">
    {actionError && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{actionError === 'duplicate' ? 'كود الفرع مستخدم بالفعل.' : actionError === 'permission' ? 'لا تملك صلاحية إدارة الفروع.' : 'تعذر حفظ بيانات الفرع. تحقق من الحقول والاتصال.'}</p>}{success && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">تم حفظ بيانات الفرع.</p>}
    <form action={saveBranch} className="mb-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
      <input type="hidden" name="active" value="on"/><h2 className="font-semibold sm:col-span-2 lg:col-span-3">إضافة فرع</h2>
      <label className="grid gap-1 text-sm">كود الفرع<input name="code" required maxLength={30} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">اسم الفرع<input name="name" required maxLength={160} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">رقم الهاتف<input name="phone" type="tel" maxLength={40} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">العنوان<input name="address" maxLength={500} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">مسؤول الفرع<select name="manager_profile_id" defaultValue="" className="rounded-lg border px-3 py-2"><option value="">غير محدد</option>{managers?.map((manager) => <option key={manager.id} value={manager.id}>{manager.full_name} · {manager.role}</option>)}</select></label>
      <button className="self-end rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ الفرع</button>
    </form>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">الفروع المسجلة ({branches?.length ?? 0})</h2><form className="flex gap-2"><input name="q" defaultValue={q} placeholder="بحث بالاسم أو الكود أو العنوان" className="rounded-lg border bg-white px-3 py-2 text-sm"/><button className="rounded-lg border bg-white px-4 text-sm">بحث</button></form></div>
    {error ? <EmptyState title="تعذر تحميل الفروع" detail="تحقق من سياسات الوصول لجدول branches."/> : branches?.length ? <div className="grid gap-4">{branches.map((branch) => <form key={branch.id} action={saveBranch} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3"><input type="hidden" name="id" value={branch.id}/><label className="grid gap-1 text-sm">الكود<input name="code" required defaultValue={branch.code ?? ''} className="rounded-lg border px-3 py-2"/></label><label className="grid gap-1 text-sm">الاسم<input name="name" required defaultValue={branch.name} className="rounded-lg border px-3 py-2"/></label><label className="grid gap-1 text-sm">الهاتف<input name="phone" defaultValue={branch.phone ?? ''} className="rounded-lg border px-3 py-2"/></label><label className="grid gap-1 text-sm">العنوان<input name="address" defaultValue={branch.address ?? ''} className="rounded-lg border px-3 py-2"/></label><label className="grid gap-1 text-sm">المسؤول<select name="manager_profile_id" defaultValue={branch.manager_profile_id ?? ''} className="rounded-lg border px-3 py-2"><option value="">غير محدد</option>{managers?.map((manager) => <option key={manager.id} value={manager.id}>{manager.full_name} · {manager.role}</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={branch.active}/> نشط</label><div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-3"><span className="text-xs text-stone-500">{(warehouses ?? []).filter((warehouse) => warehouse.branch_id === branch.id).length} مخزن · أُنشئ {new Date(branch.created_at).toLocaleDateString('ar-EG')} · السجلات التاريخية محفوظة</span><button className="rounded-full bg-stone-900 px-5 py-2.5 text-sm text-white">حفظ التعديلات</button></div><Link href="/admin/warehouses" className="text-xs text-[#80680d] underline">إدارة المخازن المرتبطة</Link></form>)}</div> : <EmptyState title="لا توجد فروع" detail="أضف الفرع الأول لتعيين مسؤولي المخازن والموظفين."/>}
  </PageFrame>;
}
