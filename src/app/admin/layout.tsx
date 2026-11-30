import { redirect } from 'next/navigation';
import { AdminLayoutShell } from '@/components/admin-sidebar';
import { isAdministrativeRole } from '@/lib/auth/roles';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { connection } from 'next/server';

export default async function AdministrationLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/account?next=/admin');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin');
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || !profile || !isAdministrativeRole(profile.role)) redirect('/account');
  return <AdminLayoutShell>{children}</AdminLayoutShell>;
}
