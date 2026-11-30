'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const schema = z.object({ id: z.string().uuid().optional(), code: z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9_-]+$/), name: z.string().trim().min(2).max(160), address: z.string().trim().max(500).optional(), phone: z.string().trim().max(40).optional(), manager_profile_id: z.preprocess((value) => value === '' ? null : value, z.string().uuid().nullable().optional()), active: z.enum(['on']).optional() });

async function authorized() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin'].includes(profile.role)) return null;
  return { supabase, user };
}

export async function saveBranch(formData: FormData): Promise<void> {
  const auth = await authorized();
  if (!auth) redirect('/admin/branches?error=permission');
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/branches?error=validation');
  const { id, active, ...fields } = parsed.data;
  const values = { ...fields, address: fields.address || null, phone: fields.phone || null, active: Boolean(active) };
  const result = id ? await auth.supabase.from('branches').update(values).eq('id', id).select('id').single() : await auth.supabase.from('branches').insert(values).select('id').single();
  if (result.error) redirect(`/admin/branches?error=${result.error.code === '23505' ? 'duplicate' : 'save'}`);
  await auth.supabase.from('audit_log').insert({ actor_id: auth.user.id, action: id ? 'update_branch' : 'create_branch', entity_type: 'branch', entity_id: result.data.id, details: { code: fields.code } });
  revalidatePath('/admin/branches');
  revalidatePath('/admin');
  redirect('/admin/branches?success=saved');
}
