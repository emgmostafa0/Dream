'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export type EmployeeActionState = { status: 'idle' | 'success' | 'error'; message: string };
const roles = ['owner', 'admin', 'sales', 'warehouse', 'finance', 'support'] as const;
const inviteSchema = z.object({ full_name: z.string().trim().min(2).max(120), email: z.email().trim().toLowerCase(), role: z.enum(roles) });
const employeeSchema = z.object({ employee_id: z.string().uuid(), role: z.enum(roles) });
const statusSchema = z.object({ employee_id: z.string().uuid(), operation: z.enum(['disable', 'enable']) });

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

export async function inviteEmployee(_previous: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const actor = await authorizeSuperAdmin();
  if (!actor) return { status: 'error', message: 'هذه العملية متاحة للمدير العام فقط.' };
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: 'error', message: 'تحقق من الاسم والبريد والدور المحدد.' };
  const admin = createSupabaseAdminClient();
  if (!admin) return { status: 'error', message: 'إعداد المفتاح الإداري غير متاح على الخادم.' };
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return { status: 'error', message: 'عنوان الموقع غير مضبوط لإرسال رابط الدعوة.' };
  let redirectTo: string;
  try { redirectTo = new URL('/auth/callback?next=%2Fadmin%2Femployees', siteUrl).toString(); }
  catch { return { status: 'error', message: 'عنوان الموقع غير صالح.' }; }

  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, { data: { full_name: parsed.data.full_name }, redirectTo });
  if (error || !data.user) return { status: 'error', message: 'تعذر إرسال الدعوة. قد يكون البريد مستخدماً بالفعل أو إعداد البريد غير مكتمل.' };
  const { error: profileError } = await admin.from('profiles').upsert({ id: data.user.id, full_name: parsed.data.full_name, role: parsed.data.role }, { onConflict: 'id' });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { status: 'error', message: 'تعذر إنشاء ملف الموظف؛ ألغيت الدعوة الجديدة.' };
  }
  const audited = await writeAudit(admin, actor.actorId, 'invite_employee', data.user.id, { email: parsed.data.email, role: parsed.data.role });
  revalidatePath('/admin/employees');
  return { status: 'success', message: audited ? 'أُرسلت دعوة الموظف بالبريد.' : 'أُرسلت الدعوة، لكن تعذر تسجيل حدث التدقيق.' };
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
  return { status: 'success', message: audited ? actionMessage : `${actionMessage} لكن تعذر حفظ حدث التدقيق.` };
}
