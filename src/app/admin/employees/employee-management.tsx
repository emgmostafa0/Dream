'use client';

import { useActionState, useMemo, useState } from 'react';
import { inviteEmployee, setEmployeeStatus, updateEmployeeDetails, updateEmployeeRole, type EmployeeActionState } from './actions';

type Branch = { id: string; name: string };
type Warehouse = { id: string; branchId: string | null; name: string };
type Employee = { id: string; email: string; fullName: string; role: string; permissions: string[]; createdAt: string; lastSignInAt: string | null; disabled: boolean; jobTitle: string; branchId: string | null; warehouseId: string | null };
const roleNames: Record<string, string> = { owner: 'مالك النظام', admin: 'مدير الإدارة', sales: 'المبيعات', warehouse: 'مسؤول المخازن', finance: 'محاسب', support: 'خدمة العملاء' };
const initialState: EmployeeActionState = { status: 'idle', message: '' };

function AssignmentFields({ branches, warehouses, branchId, warehouseId, jobTitle }: { branches: Branch[]; warehouses: Warehouse[]; branchId?: string | null; warehouseId?: string | null; jobTitle?: string }) {
  const [selectedBranch, setSelectedBranch] = useState(branchId ?? '');
  return <>
    <label className="grid gap-1 text-xs text-stone-600">المسمى الوظيفي<input name="job_title" maxLength={120} defaultValue={jobTitle ?? ''} className="rounded-lg border px-3 py-2 text-sm text-stone-900"/></label>
    <label className="grid gap-1 text-xs text-stone-600">الفرع<select name="branch_id" value={selectedBranch} onChange={(event) => setSelectedBranch(event.target.value)} className="rounded-lg border px-3 py-2 text-sm text-stone-900"><option value="">غير محدد</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
    <label className="grid gap-1 text-xs text-stone-600">المخزن<select name="assigned_warehouse_id" defaultValue={warehouseId ?? ''} className="rounded-lg border px-3 py-2 text-sm text-stone-900"><option value="">غير محدد</option>{warehouses.filter((warehouse) => !selectedBranch || warehouse.branchId === selectedBranch).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
  </>;
}

function InviteForm({ branches, warehouses }: { branches: Branch[]; warehouses: Warehouse[] }) {
  const [state, action, pending] = useActionState(inviteEmployee, initialState);
  return <form action={action} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
    <label className="grid gap-2 text-xs text-stone-600">اسم الموظف<input name="full_name" required minLength={2} maxLength={120} className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">البريد الإلكتروني<input name="email" type="email" required className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">رقم الهاتف<input name="phone" inputMode="tel" maxLength={40} className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">كلمة مرور للحساب الجديد<input name="password" type="password" maxLength={128} autoComplete="new-password" className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">الدور الأولي<select name="role" defaultValue="sales" className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900">{Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <AssignmentFields branches={branches} warehouses={warehouses}/>
    <p className="text-xs text-stone-500 sm:col-span-2 lg:col-span-4">أدخل كلمة مرور من ٦ أحرف على الأقل للحساب الجديد. إذا كان البريد مسجلًا، فسيُستخدم الحساب الحالي وكلمة مروره دون تغيير.</p>
    <button disabled={pending} className="self-end rounded-xl bg-[#17160f] px-4 py-3 text-sm font-medium text-white disabled:opacity-60">{pending ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب موظف'}</button>
    {state.message && <p role={state.status === 'error' ? 'alert' : 'status'} className={`text-sm sm:col-span-2 lg:col-span-4 ${state.status === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>{state.message}</p>}
  </form>;
}

function EmployeeRow({ employee, branches, warehouses }: { employee: Employee; branches: Branch[]; warehouses: Warehouse[] }) {
  const [roleState, roleAction, rolePending] = useActionState(updateEmployeeRole, initialState);
  const [statusState, statusAction, statusPending] = useActionState(setEmployeeStatus, initialState);
  const [assignmentState, assignmentAction, assignmentPending] = useActionState(updateEmployeeDetails, initialState);
  return <article className="grid gap-4 border-t border-stone-100 p-4">
    <div className="min-w-0"><p className="truncate text-sm font-semibold">{employee.fullName || employee.email}</p><p dir="ltr" className="mt-1 truncate text-right text-xs text-stone-500">{employee.email}</p><p className="mt-1 text-[11px] text-stone-400">{employee.disabled ? 'موقوف' : roleNames[employee.role] ?? employee.role}{employee.jobTitle ? ` · ${employee.jobTitle}` : ''} · آخر دخول: {employee.lastSignInAt ? new Date(employee.lastSignInAt).toLocaleDateString('ar-EG') : 'لم يسجل الدخول بعد'}</p></div>
    <section aria-label={`صلاحيات ${employee.fullName || employee.email}`} className="rounded-xl border border-stone-100 bg-white p-3">
      <h3 className="text-xs font-medium text-stone-600">الصلاحيات المحددة</h3>
      {employee.permissions.length ? <ul className="mt-2 flex flex-wrap gap-2">{employee.permissions.map((permission) => <li key={permission} className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] text-stone-700">{permission}</li>)}</ul> : <p className="mt-2 text-xs text-stone-500">لا توجد صلاحيات مرتبطة بالدور الحالي.</p>}
    </section>
    <div className="grid gap-3 md:grid-cols-[1fr_auto]">
      {!employee.disabled && <form action={roleAction} className="flex gap-2"><input type="hidden" name="employee_id" value={employee.id}/><select name="role" defaultValue={employee.role} className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-2 text-xs">{Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button disabled={rolePending} className="rounded-lg border border-stone-300 px-3 text-xs disabled:opacity-50">حفظ الدور</button></form>}
      <form action={statusAction} onSubmit={(event) => { if (!employee.disabled && !window.confirm(`سيُوقف وصول ${employee.email} إلى صلاحيات الموظفين. هل تريد المتابعة؟`)) event.preventDefault(); }} className="flex gap-2"><input type="hidden" name="employee_id" value={employee.id}/><input type="hidden" name="operation" value={employee.disabled ? 'enable' : 'disable'}/><button disabled={statusPending} className={`w-full rounded-lg px-3 py-2 text-xs disabled:opacity-50 ${employee.disabled ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{statusPending ? 'جارٍ التحديث…' : employee.disabled ? 'إعادة التفعيل' : 'إيقاف الموظف'}</button></form>
    </div>
    <form action={assignmentAction} className="grid gap-3 rounded-xl bg-stone-50 p-3 sm:grid-cols-2 lg:grid-cols-4"><input type="hidden" name="employee_id" value={employee.id}/><AssignmentFields branches={branches} warehouses={warehouses} branchId={employee.branchId} warehouseId={employee.warehouseId} jobTitle={employee.jobTitle}/><button disabled={assignmentPending} className="self-end rounded-lg bg-white px-4 py-2 text-xs font-medium shadow-sm disabled:opacity-50">{assignmentPending ? 'جارٍ الحفظ…' : 'حفظ التعيين'}</button></form>
    {(roleState.message || statusState.message || assignmentState.message) && <p role={[roleState, statusState, assignmentState].some((state) => state.status === 'error') ? 'alert' : 'status'} className={`text-xs ${[roleState, statusState, assignmentState].some((state) => state.status === 'error') ? 'text-rose-700' : 'text-emerald-700'}`}>{roleState.message || statusState.message || assignmentState.message}</p>}
  </article>;
}

export function EmployeeManagement({ employees, branches, warehouses, permissionsAvailable }: { employees: Employee[]; branches: Branch[]; warehouses: Warehouse[]; permissionsAvailable: boolean }) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => employees.filter((employee) => `${employee.fullName} ${employee.email} ${employee.role} ${employee.jobTitle}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [employees, query]);
  return <div className="grid gap-5"><InviteForm branches={branches} warehouses={warehouses}/>{!permissionsAvailable && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">تم تحميل الموظفين، لكن تعذر تحميل الصلاحيات من قاعدة البيانات. تحقق من ترحيلات الأدوار والصلاحيات.</p>}<label className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4"><span className="text-xs text-stone-500">بحث</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="الاسم أو البريد أو الدور" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></label><section className="overflow-hidden rounded-2xl border border-stone-200 bg-white"><div className="grid gap-1 p-4"><h2 className="font-semibold">حسابات الموظفين ({visible.length})</h2><p className="text-xs text-stone-500">إنشاء الحساب وإدارة الدور والتعيين وحالة الوصول. لا يتغير دور المدير العام من هذه الصفحة.</p></div>{visible.length ? visible.map((employee) => <EmployeeRow key={employee.id} employee={employee} branches={branches} warehouses={warehouses}/>) : <p className="border-t border-stone-100 p-8 text-center text-sm text-stone-500">لا يوجد موظفون مطابقون.</p>}</section></div>;
}
