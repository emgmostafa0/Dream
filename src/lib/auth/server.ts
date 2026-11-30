import 'server-only';

import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function hasServerPermission(permission: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return false;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data, error } = await supabase.rpc('has_permission', { required_permission: permission });
  return !error && data === true;
}

export async function requireServerPermission(permission: string) {
  if (!(await hasServerPermission(permission))) throw new Error('غير مخول لتنفيذ هذه العملية.');
}
