'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { User } from '@supabase/supabase-js';

export type EmployeeActionState = { status: 'idle' | 'success' | 'error'; message: string };
const roles = ['owner', 'admin', 'sales', 'warehouse', 'finance', 'support'] as const;
const optionalUuid = z.preprocess((value) => value === '' ? null : value, z.string().uuid().nullable().optional());
const inviteSchema = z.object({ full_name: z.string().trim().min(2).max(120), email: z.email().trim().toLowerCase(), phone: z.string().trim().max(40).optional(), password: z.string().max(128).optional(), role: z.enum(roles), job_title: z.string().trim().max(120).optional(), branch_id: optionalUuid, assigned_warehouse_id: optionalUuid });
const employeeSchema = z.object({ employee_id: z.string().uuid(), role: z.enum(roles) });
const statusSchema = z.object({ employee_id: z.string().uuid(), operation: z.enum(['disable', 'enable']) });
const employeeDetailsSchema = z.object({ employee_id: z.string().uuid(), job_title: z.string().trim().max(120).optional(), branch_id: optionalUuid, assigned_warehouse_id: optionalUuid });

async function authorizeSuperAdmin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || profile?.role !== 'super_admin') return null;
  return { actorId: user.id };
}

async function writeAudit(admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>, actorId: string, action: string, targetId: string, details: Record<string, unknown>) {
  const { error } = await admin.from('audit_log').insert({ actor_id: actorId, action, entity_type: 'employee', entity_id: targetId, details });
  return !error;
}

async function findAuthUserByEmail(admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>, email: string) {
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return { user: null, error };
    const user = data.users.find((item) => item.email?.toLowerCase() === email);
    if (user) return { user, error: null };
    if (data.users.length < 1000) return { user: null, error: null };
  }
}

function isTransientSupabaseError(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { status?: unknown; message?: unknown };
  const status = Number(candidate.status);
  return (Number.isFinite(status) && (status === 0 || status >= 500)) || (typeof candidate.message === 'string' && /fetch failed|network|connection reset|timed out|timeout|temporarily unavailable|gateway/i.test(candidate.message));
}

export async function inviteEmployee(_previous: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const actor = await authorizeSuperAdmin();
  if (!actor) return { status: 'error', message: 'هذه العملية متاحة للمدير العام فقط.' };
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    if (fields.has('email')) return { status: 'error', message: '\u0623\u062f\u062e\u0644\u0020\u0628\u0631\u064a\u062f\u064b\u0627\u0020\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a\u064b\u0627\u0020\u0635\u062d\u064a\u062d\u064b\u0627\u002e' };
    if (fields.has('role')) return { status: 'error', message: '\u0627\u062e\u062a\u0631\u0020\u062f\u0648\u0631\u064b\u0627\u0020\u0648\u0638\u064a\u0641\u064a\u064b\u0627\u0020\u0635\u062d\u064a\u062d\u064b\u0627\u002e' };
    return { status: 'error', message: '\u062a\u062d\u0642\u0642\u0020\u0645\u0646\u0020\u0627\u0633\u0645\u0020\u0627\u0644\u0645\u0648\u0638\u0641\u0020\u0648\u0631\u0642\u0645\u0020\u0627\u0644\u0647\u0627\u062a\u0641\u0020\u0648\u0627\u0644\u0641\u0631\u0639\u0020\u0648\u0627\u0644\u0645\u062e\u0632\u0646\u002e' };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: 'error', message: 'إعداد المفتاح الإداري غير متاح على الخادم.' };
  let branchId = parsed.data.branch_id ?? null;
  if (parsed.data.assigned_warehouse_id) {
    const { data: warehouse } = await admin.from('warehouses').select('branch_id').eq('id', parsed.data.assigned_warehouse_id).maybeSingle();
    if (!warehouse || (parsed.data.branch_id && warehouse.branch_id !== parsed.data.branch_id)) return { status: 'error', message: 'المخزن المحدد لا يتبع الفرع المختار.' };
    branchId ??= warehouse.branch_id;
  }
  let employeeUser: User | null = null;
  let createdNewAccount = false;
  if (parsed.data.password) {
    const { data, error } = await admin.auth.admin.createUser({ email: parsed.data.email, password: parsed.data.password, email_confirm: true, user_metadata: { full_name: parsed.data.full_name } });
    if (data.user) {
      employeeUser = data.user;
      createdNewAccount = true;
    } else if (error?.code !== 'email_exists') {
      console.error('Employee account creation failed:', error?.code, error?.message);
      if (!isTransientSupabaseError(error)) return { status: 'error', message: 'تعذر إنشاء الحساب. تحقق من كلمة المرور وإعدادات تسجيل الدخول.' };
    }
  }
  if (!employeeUser) {
    const existing = await findAuthUserByEmail(admin, parsed.data.email);
    if (existing.error) return { status: 'error', message: '\u062a\u0639\u0630\u0631\u0020\u0627\u0644\u0628\u062d\u062b\u0020\u0639\u0646\u0020\u0627\u0644\u062d\u0633\u0627\u0628\u0020\u0627\u0644\u0645\u0631\u062a\u0628\u0637\u0020\u0628\u0627\u0644\u0628\u0631\u064a\u062f\u002e\u0020\u062a\u062d\u0642\u0642\u0020\u0645\u0646\u0020\u0627\u0644\u0627\u062a\u0635\u0627\u0644\u0020\u062b\u0645\u0020\u0623\u0639\u062f\u0020\u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629\u002e' };
    if (!existing.user) return { status: 'error', message: '\u0623\u062f\u062e\u0644\u0020\u0643\u0644\u0645\u0629\u0020\u0645\u0631\u0648\u0631\u0020\u0644\u0644\u062d\u0633\u0627\u0628\u0020\u0627\u0644\u062c\u062f\u064a\u062f\u060c\u0020\u0623\u0648\u0020\u0627\u0633\u062a\u062e\u062f\u0645\u0020\u0628\u0631\u064a\u062f\u064b\u0627\u0020\u0645\u0631\u062a\u0628\u0637\u064b\u0627\u0020\u0628\u062d\u0633\u0627\u0628\u0020\u0645\u0648\u062c\u0648\u062f\u002e' };
    employeeUser = existing.user;
  }

  const existingProfile = await admin.from('profiles').select('role').eq('id', employeeUser.id).maybeSingle();
  if (existingProfile.error) {
    console.error('Employee profile lookup failed:', existingProfile.error);
    return { status: 'error', message: 'تعذر التحقق من الحساب. أعد المحاولة؛ سيُستخدم الحساب نفسه دون تكراره.' };
  }
  if (existingProfile.data?.role === 'super_admin') {
    return { status: 'error', message: '\u0644\u0627\u0020\u064a\u0645\u0643\u0646\u0020\u0627\u0633\u062a\u062e\u062f\u0627\u0645\u0020\u062d\u0633\u0627\u0628\u0020\u0627\u0644\u0645\u062f\u064a\u0631\u0020\u0627\u0644\u0623\u0639\u0644\u0649\u0020\u0643\u0645\u0648\u0638\u0641\u002e' };
  }
  if (employeeUser.app_metadata?.dream_employee_status === 'disabled' || Boolean(employeeUser.banned_until && new Date(employeeUser.banned_until) > new Date())) {
    return { status: 'error', message: '\u0647\u0630\u0627\u0020\u0627\u0644\u062d\u0633\u0627\u0628\u0020\u0645\u0648\u0642\u0648\u0641\u002e\u0020\u0623\u0639\u062f\u0020\u062a\u0641\u0639\u064a\u0644\u0647\u0020\u0645\u0646\u0020\u0642\u0627\u0626\u0645\u0629\u0020\u0627\u0644\u0645\u0648\u0638\u0641\u064a\u0646\u0020\u0623\u0648\u0644\u064b\u0627\u002e' };
  }

  let profile: { id: string; role: string } | null = null;
  let profileError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await admin.from('profiles').upsert({ id: employeeUser.id, full_name: parsed.data.full_name, phone: parsed.data.phone || null, role: parsed.data.role, job_title: parsed.data.job_title || null, branch_id: branchId, assigned_warehouse_id: parsed.data.assigned_warehouse_id ?? null }, { onConflict: 'id' }).select('id,role').single();
    profile = result.data;
    profileError = result.error;
    if (!result.error || !isTransientSupabaseError(result.error)) break;
    console.error('Temporary employee profile save failure:', result.error.code, result.error.message, `attempt ${attempt + 1}`);
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  if (profileError || !profile || profile.role !== parsed.data.role) {
    console.error('Employee profile save failed:', profileError);
    return { status: 'error', message: '\u062a\u0639\u0630\u0631\u0020\u062d\u0641\u0638\u0020\u0628\u064a\u0627\u0646\u0627\u062a\u0020\u0627\u0644\u0645\u0648\u0638\u0641\u002e\u0020\u0623\u0639\u062f\u0020\u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629\u0020\u0628\u0627\u0644\u0628\u0631\u064a\u062f\u0020\u0646\u0641\u0633\u0647\u0020\u0644\u0625\u0643\u0645\u0627\u0644\u0020\u0627\u0644\u062d\u0641\u0638\u0020\u0628\u062f\u0648\u0646\u0020\u0625\u0646\u0634\u0627\u0621\u0020\u062d\u0633\u0627\u0628\u0020\u0645\u0643\u0631\u0631\u002e' };
  }
  const audited = await writeAudit(admin, actor.actorId, 'create_employee', employeeUser.id, { email: parsed.data.email, role: parsed.data.role, reused_existing_account: !createdNewAccount });
  revalidatePath('/admin/employees');
  revalidatePath('/admin', 'layout');
  return { status: 'success', message: audited ? (createdNewAccount ? 'تم إنشاء حساب الموظف.' : 'تمت إضافة الحساب الموجود إلى الموظفين.') : 'تم حفظ الموظف، لكن تعذر تسجيل حدث التدقيق.' };
}

export async function updateEmployeeRole(_previous: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const actor = await authorizeSuperAdmin();
  if (!actor) return { status: 'error', message: 'هذه العملية متاحة للمدير العام فقط.' };
  const parsed = employeeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: 'بيانات الموظف غير صالحة.' };
  if (parsed.data.employee_id === actor.actorId) return { status: 'error', message: 'لا يمكن تغيير دور حساب المدير العام الحالي من هذه الصفحة.' };
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: 'error', message: 'إعداد المفتاح الإداري غير متاح على الخادم.' };
  const { data: target, error: readError } = await admin.from('profiles').select('role').eq('id', parsed.data.employee_id).maybeSingle();
  if (readError || !target || target.role === 'super_admin') return { status: 'error', message: 'تعذر تعديل هذا الحساب.' };
  const { error } = await admin.from('profiles').update({ role: parsed.data.role }).eq('id', parsed.data.employee_id);
  if (error) return { status: 'error', message: 'تعذر تحديث دور الموظف.' };
  const audited = await writeAudit(admin, actor.actorId, 'change_employee_role', parsed.data.employee_id, { from: target.role, to: parsed.data.role });
  revalidatePath('/admin'); revalidatePath('/admin/employees');
  return { status: 'success', message: audited ? 'تم تحديث دور الموظف.' : 'تم تحديث الدور، لكن تعذر حفظ حدث التدقيق.' };
}

export async function updateEmployeeDetails(_previous: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const actor = await authorizeSuperAdmin();
  if (!actor) return { status: 'error', message: 'هذه العملية متاحة للمدير العام فقط.' };
  const parsed = employeeDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || parsed.data.employee_id === actor.actorId) return { status: 'error', message: 'بيانات التعيين غير صالحة.' };
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: 'error', message: 'مفتاح الإدارة غير متاح على الخادم.' };
  let branchId = parsed.data.branch_id ?? null;
  if (parsed.data.assigned_warehouse_id) {
    const { data: warehouse, error: warehouseError } = await admin.from('warehouses').select('branch_id').eq('id', parsed.data.assigned_warehouse_id).maybeSingle();
    if (warehouseError || !warehouse || (branchId && warehouse.branch_id !== branchId)) return { status: 'error', message: 'المخزن لا يتبع الفرع المختار.' };
    branchId ??= warehouse.branch_id;
  }
  const { error } = await admin.from('profiles').update({ job_title: parsed.data.job_title || null, branch_id: branchId, assigned_warehouse_id: parsed.data.assigned_warehouse_id ?? null }).eq('id', parsed.data.employee_id);
  if (error) return { status: 'error', message: 'تعذر حفظ تعيين الموظف.' };
  const audited = await writeAudit(admin, actor.actorId, 'update_employee_assignment', parsed.data.employee_id, { branch_id: branchId, warehouse_id: parsed.data.assigned_warehouse_id ?? null, job_title: parsed.data.job_title || null });
  revalidatePath('/admin/employees'); revalidatePath('/admin/branches'); revalidatePath('/admin/warehouses');
  return { status: 'success', message: audited ? 'تم حفظ تعيين الموظف.' : 'تم حفظ التعيين، لكن تعذر تسجيل حدث التدقيق.' };
}

export async function setEmployeeStatus(_previous: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const actor = await authorizeSuperAdmin();
  if (!actor) return { status: 'error', message: 'هذه العملية متاحة للمدير العام فقط.' };
  const parsed = statusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || parsed.data.employee_id === actor.actorId) return { status: 'error', message: 'تعذر تنفيذ حالة الحساب المطلوبة.' };
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: 'error', message: 'إعداد المفتاح الإداري غير متاح على الخادم.' };
  const [{ data: targetProfile, error: profileReadError }, { data: targetAuth, error: authReadError }] = await Promise.all([
    admin.from('profiles').select('role').eq('id', parsed.data.employee_id).maybeSingle(),
    admin.auth.admin.getUserById(parsed.data.employee_id),
  ]);
  if (profileReadError || authReadError || !targetProfile || !targetAuth.user || targetProfile.role === 'super_admin') return { status: 'error', message: 'تعذر تعديل هذا الحساب.' };

  let audited = true;
  if (parsed.data.operation === 'disable') {
    if (targetProfile.role === 'customer') return { status: 'error', message: 'الحساب ليس موظفاً نشطاً.' };
    const { error: roleError } = await admin.from('profiles').update({ role: 'customer' }).eq('id', parsed.data.employee_id);
    if (roleError) return { status: 'error', message: 'تعذر إيقاف صلاحيات الموظف في قاعدة البيانات.' };
    const appMetadata = { ...targetAuth.user.app_metadata, dream_employee_status: 'disabled', dream_previous_role: targetProfile.role };
    const { error: banError } = await admin.auth.admin.updateUserById(parsed.data.employee_id, { app_metadata: appMetadata, ban_duration: '876000h' });
    if (banError) {
      await admin.from('profiles').update({ role: targetProfile.role }).eq('id', parsed.data.employee_id);
      return { status: 'error', message: 'تعذر حظر تسجيل الدخول؛ أُعيد الدور السابق.' };
    }
    audited = await writeAudit(admin, actor.actorId, 'disable_employee', parsed.data.employee_id, { previous_role: targetProfile.role });
  } else {
    const restoredRole = targetAuth.user.app_metadata?.dream_previous_role;
    if (targetAuth.user.app_metadata?.dream_employee_status !== 'disabled' || typeof restoredRole !== 'string' || !(roles as readonly string[]).includes(restoredRole)) return { status: 'error', message: 'لم يُعثر على دور سابق آمن لاستعادة الحساب.' };
    const { error: unbanError } = await admin.auth.admin.updateUserById(parsed.data.employee_id, { app_metadata: { ...targetAuth.user.app_metadata, dream_employee_status: 'active', dream_previous_role: null }, ban_duration: 'none' });
    if (unbanError) return { status: 'error', message: 'تعذر إعادة تفعيل تسجيل الدخول.' };
    const { error: roleError } = await admin.from('profiles').update({ role: restoredRole }).eq('id', parsed.data.employee_id);
    if (roleError) {
      await admin.auth.admin.updateUserById(parsed.data.employee_id, { app_metadata: { ...targetAuth.user.app_metadata, dream_employee_status: 'disabled', dream_previous_role: restoredRole }, ban_duration: '876000h' });
      return { status: 'error', message: 'تعذر استعادة الدور؛ أعيد حظر الحساب.' };
    }
    audited = await writeAudit(admin, actor.actorId, 'enable_employee', parsed.data.employee_id, { restored_role: restoredRole });
  }
  revalidatePath('/admin'); revalidatePath('/admin/employees');
  const actionMessage = parsed.data.operation === 'disable' ? 'أوقفت صلاحيات الموظف وحظرت تسجيل الدخول.' : 'أعيد تفعيل الموظف بدوره السابق.';
  return { status: 'success', message: audited ? actionMessage : `${actionMessage} تعذر تسجيل حدث التدقيق.` };
}
