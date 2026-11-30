'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const schema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  branch_id: z.string().uuid(),
  active: z.enum(['on']).optional(),
});

async function authorized() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || !profile || !['super_admin', 'owner', 'admin'].includes(profile.role)) return null;
  return { supabase, user };
}

export async function saveWarehouse(formData: FormData): Promise<void> {
  const auth = await authorized();
  if (!auth) redirect('/admin/warehouses?error=permission');
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/warehouses?error=validation');

  const { id, active, ...fields } = parsed.data;
  const values = { ...fields, code: fields.code.toUpperCase(), active: Boolean(active) };
  const result = id
    ? await auth.supabase.from('warehouses').update(values).eq('id', id).select('id').single()
    : await auth.supabase.from('warehouses').insert(values).select('id').single();
  if (result.error) {
    console.error('Warehouse save failed:', { code: result.error.code, message: result.error.message, details: result.error.details, hint: result.error.hint });
    const duplicate = result.error.code === '23505';
    redirect(`/admin/warehouses?error=${duplicate ? 'duplicate' : 'save'}`);
  }

  const action = id ? 'update_warehouse' : 'create_warehouse';
  await auth.supabase.from('audit_log').insert({
    actor_id: auth.user.id,
    action,
    entity_type: 'warehouse',
    entity_id: result.data.id,
    details: { code: values.code, branch_id: values.branch_id, active: values.active },
  });
  revalidatePath('/admin/warehouses');
  revalidatePath('/admin/branches');
  revalidatePath('/admin');
  redirect('/admin/warehouses?success=saved');
}
