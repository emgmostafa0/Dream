'use client';

import { useActionState, useMemo, useState } from 'react';
import { inviteEmployee, setEmployeeStatus, updateEmployeeRole, type EmployeeActionState } from './actions';

type Employee = { id: string; email: string; fullName: string; role: string; createdAt: string; lastSignInAt: string | null; disabled: boolean };
const roleNames: Record<string, string> = { owner: 'مالك النظام', admin: 'مدير الإدارة', sales: 'مدير المبيعات', warehouse: 'مسؤول المخازن', finance: 'محاسب', support: 'خدمة العملاء' };
const initialState: EmployeeActionState = { status: 'idle', message: '' };

function InviteForm() {
  const [state, action, pending] = useActionState(inviteEmployee, initialState);
  return <form action={action} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
    <label className="grid gap-2 text-xs text-stone-600">اسم الموظف<input name="full_name" required minLength={2} maxLength={120} className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">البريد الإلكتروني<input name="email" type="email" required className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900"/></label>
    <label className="grid gap-2 text-xs text-stone-600">الدور الأولي<select name="role" defaultValue="sales" className="rounded-xl border border-stone-200 px-3 py-3 text-sm text-stone-900">{Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <button disabled={pending} className="self-end rounded-xl bg-[#17160f] px-4 py-3 text-sm font-medium text-white disabled:opacity-60">{pending ? 'جارٍ إرسال الدعوة…' : 'إرسال دعوة موظف'}</button>
    {state.message && <p role={state.status === 'error' ? 'alert' : 'status'} className={`text-sm sm:col-span-2 lg:col-span-4 ${state.status === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>{state.message}</p>}
  </form>;
}

function EmployeeRow({ employee }: { employee: Employee }) {
  const [roleState, roleAction, rolePending] = useActionState(updateEmployeeRole, initialState);
  const [statusState, statusAction, statusPending] = useActionState(setEmployeeStatus, initialState);
  return <article className="grid gap-4 border-t border-stone-100 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_12rem] sm:items-center">
    <div className="min-w-0"><p className="truncate text-sm font-semibold">{employee.fullName || employee.email}</p><p dir="ltr" className="mt-1 truncate text-right text-xs text-stone-500">{employee.email}</p><p className="mt-1 text-[11px] text-stone-400">{employee.disabled ? 'موقوف' : roleNames[employee.role] ?? employee.role} · آخر دخول: {employee.lastSignInAt ? new Date(employee.lastSignInAt).toLocaleDateString('ar-EG') : 'لم يسجل الدخول بعد'}</p></div>
    {!employee.disabled && <form action={roleAction} className="flex gap-2"><input type="hidden" name="employee_id" value={employee.id}/><select name="role" defaultValue={employee.role} className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-2 text-xs">{Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button disabled={rolePending} className="rounded-lg border border-stone-300 px-3 text-xs disabled:opacity-50">حفظ</button></form>}
    <form action={statusAction} onSubmit={(event) => { if (!employee.disabled && !window.confirm(`سيُوقف وصول ${employee.email} إلى صلاحيات الموظفين. هل تريد المتابعة؟`)) event.preventDefault(); }} className="flex gap-2"><input type="hidden" name="employee_id" value={employee.id}/><input type="hidden" name="operation" value={employee.disabled ? 'enable' : 'disable'}/><button disabled={statusPending} className={`w-full rounded-lg px-3 py-2 text-xs disabled:opacity-50 ${employee.disabled ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{statusPending ? 'جارٍ التحديث…' : employee.disabled ? 'إعادة التفعيل' : 'إيقاف الموظف'}</button></form>
    {(roleState.message || statusState.message) && <p role={(roleState.status === 'error' || statusState.status === 'error') ? 'alert' : 'status'} className={`text-xs sm:col-span-3 ${(roleState.status === 'error' || statusState.status === 'error') ? 'text-rose-700' : 'text-emerald-700'}`}>{roleState.message || statusState.message}</p>}
  </article>;
}

export function EmployeeManagement({ employees }: { employees: Employee[] }) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => employees.filter((employee) => `${employee.fullName} ${employee.email} ${employee.role}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())), [employees, query]);
  return <div className="grid gap-5"><InviteForm/><label className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4"><span className="text-xs text-stone-500">بحث</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="الاسم أو البريد أو الدور" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></label><section className="overflow-hidden rounded-2xl border border-stone-200 bg-white"><div className="grid gap-1 p-4"><h2 className="font-semibold">حسابات الموظفين ({visible.length})</h2><p className="text-xs text-stone-500">الدعوات تُرسل بالبريد. لا يتغير دور المدير العام من هذه الصفحة.</p></div>{visible.length ? visible.map((employee) => <EmployeeRow key={employee.id} employee={employee}/>) : <p className="border-t border-stone-100 p-8 text-center text-sm text-stone-500">لا يوجد موظفون مطابقون.</p>}</section></div>;
}
