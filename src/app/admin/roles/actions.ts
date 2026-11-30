'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function manager() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  return profile?.role === 'super_admin' ? { supabase, user } : null;
}

export async function saveRole(form: FormData) {
  const auth = await manager();
  const id = String(form.get('id') ?? '');
  const name = String(form.get('name') ?? '').trim();
  const slug = String(form.get('slug') ?? '').trim().toLowerCase();
  const description = String(form.get('description') ?? '').trim();
  const permissions = form.getAll('permission').map(String);
  if (!auth || name.length < 2 || name.length > 80 || !/^[a-z][a-z0-9_]{1,48}$/.test(slug)) return { ok: false, message: 'بيانات الدور غير صالحة.' };
  const { data: known } = await auth.supabase.from('access_permissions').select('key').in('key', permissions);
  if (known?.length !== permissions.length) return { ok: false, message: 'تتضمن الصلاحيات المحددة قيمة غير معروفة.' };
  let roleId = id;
  if (id) {
    const { data: role } = await auth.supabase.from('access_roles').select('id,protected').eq('id', id).maybeSingle();
    if (!role || role.protected) return { ok: false, message: 'لا يمكن تعديل دور نظام محمي.' };
    const { error } = await auth.supabase.from('access_roles').update({ name, description: description || null, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) return { ok: false, message: 'تعذر تعديل الدور.' };
  } else {
    const { data: role, error } = await auth.supabase.from('access_roles').insert({ name, slug, description: description || null, created_by: auth.user.id }).select('id').single();
    if (error || !role) return { ok: false, message: 'تعذر إنشاء الدور؛ تحقق من عدم تكرار المعرّف.' };
    roleId = role.id;
  }
  const { error: clearError } = await auth.supabase.from('access_role_permissions').delete().eq('role_id', roleId);
  if (clearError) return { ok: false, message: 'حُفظ الدور لكن تعذر تحديث صلاحياته.' };
  if (permissions.length) {
    const { error } = await auth.supabase.from('access_role_permissions').insert(permissions.map((permission_key) => ({ role_id: roleId, permission_key })));
    if (error) return { ok: false, message: 'حُفظ الدور لكن تعذر ربط الصلاحيات.' };
  }
  revalidatePath('/admin/roles'); revalidatePath('/admin/employees');
  return { ok: true, message: 'تم حفظ الدور وصلاحياته.' };
}

export async function deleteRole(form: FormData) {
  const auth = await manager(); const id = String(form.get('id') ?? '');
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'بيانات الدور غير صالحة.' };
  const { data: role } = await auth.supabase.from('access_roles').select('id,protected').eq('id', id).maybeSingle();
  if (!role || role.protected) return { ok: false, message: 'لا يمكن حذف دور نظام محمي.' };
  const { count, error: countError } = await auth.supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('custom_role_id', id);
  if (countError || count) return { ok: false, message: 'لا يمكن حذف دور مرتبط بموظفين.' };
  const { error } = await auth.supabase.from('access_roles').delete().eq('id', id);
  if (error) return { ok: false, message: 'تعذر حذف الدور.' };
  revalidatePath('/admin/roles');
  return { ok: true, message: 'تم حذف الدور.' };
}
