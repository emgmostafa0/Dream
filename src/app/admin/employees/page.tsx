import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { EmployeeManagement } from './employee-management';

export const instant = false;

export default async function EmployeesPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الموظفون" description="إدارة حسابات الموظفين."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'super_admin') notFound();
  const admin = createSupabaseAdminClient();
  if (!admin) return <PageFrame title="الموظفون" description="إدارة حسابات الموظفين."><EmptyState title="إعداد الخادم غير مكتمل" detail="لم يتم تهيئة مفتاح Supabase الإداري على الخادم."/></PageFrame>;

  const authUsers = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return <PageFrame title="الموظفون" description="إدارة حسابات الموظفين."><EmptyState title="تعذر تحميل الموظفين" detail="فشل استعلام Supabase Auth Admin. تحقق من مفتاح الخادم وصلاحية الإدارة."/></PageFrame>;
    authUsers.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const ids = authUsers.map((item) => item.id);
  const profiles = [];
  for (let index = 0; index < ids.length; index += 100) {
    const { data } = await admin.from('profiles').select('id,full_name,role,created_at').in('id', ids.slice(index, index + 100));
    profiles.push(...(data ?? []));
  }
  const profileById = new Map(profiles.map((item) => [item.id, item]));
  const employees = authUsers.flatMap((authUser) => {
    const employeeProfile = profileById.get(authUser.id);
    const disabled = authUser.app_metadata?.dream_employee_status === 'disabled' || Boolean(authUser.banned_until && new Date(authUser.banned_until) > new Date());
    if (!employeeProfile || (employeeProfile.role === 'customer' && !disabled) || employeeProfile.role === 'super_admin') return [];
    return [{ id: authUser.id, email: authUser.email ?? '', fullName: employeeProfile.full_name ?? '', role: disabled ? String(authUser.app_metadata?.dream_previous_role ?? 'موظف') : employeeProfile.role, createdAt: employeeProfile.created_at, lastSignInAt: authUser.last_sign_in_at ?? null, disabled }];
  }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  return <PageFrame title="الموظفون" description="دعوة الموظفين وإدارة الأدوار المحددة مسبقاً وحالة الوصول."><EmployeeManagement employees={employees}/></PageFrame>;
}
