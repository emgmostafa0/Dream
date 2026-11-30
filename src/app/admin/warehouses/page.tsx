import { EmptyState, PageFrame } from '@/components/site';
import { connection } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveWarehouse } from './actions';

export const instant = false;

type SearchParams = { q?: string; branch?: string; error?: string; success?: string };

export default async function WarehousesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  const filters = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="إدارة المخازن" description="ربط المخازن بالفروع وإدارة حالتها."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="إدارة المخازن" description="ربط المخازن بالفروع وإدارة حالتها."><EmptyState title="سجل الدخول أولًا" detail="تتطلب إدارة المخازن جلسة موظف." /></PageFrame>;
  const [{ data: profile }, { data: branches, error: branchesError }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('branches').select('id,code,name,active').order('name'),
  ]);
  if (branchesError) console.error('Warehouse page branch load failed:', { code: branchesError.code, message: branchesError.message, details: branchesError.details, hint: branchesError.hint });
  if (!profile || !['super_admin', 'owner', 'admin'].includes(profile.role)) return <PageFrame title="إدارة المخازن" description="ربط المخازن بالفروع وإدارة حالتها."><EmptyState title="لا تملك صلاحية الإدارة" detail="هذه الشاشة متاحة لمدير النظام والإدارة." /></PageFrame>;

  const canCreate = !branchesError && Boolean(branches?.some((branch) => branch.active));
  let query = supabase.from('warehouses').select('id,code,branch_id,name,active,created_at').order('name');
  if (filters.branch) query = query.eq('branch_id', filters.branch);
  if (filters.q?.trim()) {
    const term = filters.q.trim().slice(0, 80).replace(/[%,()]/g, ' ');
    query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%`);
  }
  const { data: warehouses, error } = await query;
  if (error) console.error('Warehouse page warehouse load failed:', { code: error.code, message: error.message, details: error.details, hint: error.hint });
  const branchNames = new Map((branches ?? []).map((branch) => [branch.id, branch.name]));

  return <PageFrame title="إدارة المخازن" description="أنشئ المخزن داخل فرع، وعدّل بياناته أو عطّله مع الاحتفاظ بسجلاته التاريخية.">
    {filters.error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{filters.error === 'permission' ? 'لا تملك صلاحية إدارة المخازن.' : filters.error === 'validation' ? 'راجع الرمز والاسم والفرع المحدد.' : filters.error === 'duplicate' ? 'رمز المخزن مستخدم بالفعل.' : 'تعذر حفظ المخزن. تحقق من اتصال قاعدة البيانات والبيانات.'}</p>}
    {filters.success && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">تم حفظ بيانات المخزن.</p>}

    {canCreate ? <form action={saveWarehouse} className="mb-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="active" value="on" />
      <h2 className="font-semibold sm:col-span-2 lg:col-span-4">إضافة مخزن</h2>
      <label className="grid gap-1 text-sm">رمز المخزن<input name="code" required maxLength={30} className="rounded-lg border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">اسم المخزن<input name="name" required minLength={2} maxLength={160} className="rounded-lg border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">الفرع<select name="branch_id" required defaultValue="" className="rounded-lg border px-3 py-2"><option value="" disabled>اختر الفرع</option>{branches?.filter((branch) => branch.active).map((branch) => <option key={branch.id} value={branch.id}>{branch.name} · {branch.code ?? '—'}</option>)}</select></label>
      <div className="flex items-end"><button className="w-full rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">حفظ المخزن</button></div>
    </form> : <p className="mb-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">أضف فرعًا نشطًا قبل إنشاء مخزن.</p>}

    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">المخازن ({warehouses?.length ?? 0})</h2><form className="flex flex-wrap gap-2"><input name="q" defaultValue={filters.q} placeholder="ابحث بالاسم أو الرمز" className="rounded-lg border bg-white px-3 py-2 text-sm" /><select name="branch" defaultValue={filters.branch ?? ''} className="rounded-lg border bg-white px-3 py-2 text-sm"><option value="">كل الفروع</option>{branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><button className="rounded-lg border bg-white px-4 text-sm">بحث</button></form></div>

    {branchesError ? <EmptyState title="تعذر تحميل الفروع" detail="تحقق من صلاحيات قراءة الفروع قبل إدارة المخازن." /> : error ? <EmptyState title="تعذر تحميل المخازن" detail="تحقق من ترحيل قاعدة البيانات وسياسة الوصول إلى جدول warehouses." /> : warehouses?.length ? <div className="grid gap-4">{warehouses.map((warehouse) => <form key={warehouse.id} action={saveWarehouse} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="id" value={warehouse.id} />
      <label className="grid gap-1 text-sm">الرمز<input name="code" required maxLength={30} defaultValue={warehouse.code ?? ''} className="rounded-lg border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">الاسم<input name="name" required minLength={2} maxLength={160} defaultValue={warehouse.name} className="rounded-lg border px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">الفرع<select name="branch_id" required defaultValue={warehouse.branch_id ?? ''} className="rounded-lg border px-3 py-2">{branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}{branch.active ? '' : ' (معطل)'}</option>)}</select></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={warehouse.active} /> نشط</label>
      <div className="flex items-center justify-between gap-2 text-xs text-stone-500 sm:col-span-2 lg:col-span-4"><span>{branchNames.get(warehouse.branch_id ?? '') ?? 'فرع قديم غير معين'} · يحتفظ السجل بتاريخ حركاته</span><button className="rounded-full bg-stone-900 px-5 py-2.5 text-sm text-white">حفظ التعديلات</button></div>
    </form>)}</div> : <EmptyState title="لا توجد مخازن مطابقة" detail="أضف المخزن الأول واختر فرعًا نشطًا." />}
  </PageFrame>;
}
