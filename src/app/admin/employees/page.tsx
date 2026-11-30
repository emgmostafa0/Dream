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
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return <PageFrame title="الموظفون" description="إدارة حسابات الموظفين."><EmptyState title="تعذر تحميل الموظفين" detail="فشل استعلام Supabase Auth Admin. تحقق من مفتاح الخادم وصلاحية الإدارة."/></PageFrame>;
    authUsers.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const ids = authUsers.map((item) => item.id);
  const profiles = [];
  for (let index = 0; index < ids.length; index += 100) {
    const { data, error } = await admin.from('profiles').select('id,full_name,role,created_at,job_title,branch_id,assigned_warehouse_id,custom_role_id').in('id', ids.slice(index, index + 100));
    if (error) return <PageFrame title="الموظفون" description="إدارة حسابات الموظفين."><EmptyState title="تعذر تحميل ملفات الموظفين" detail="تعذر قراءة بيانات الموظفين من قاعدة البيانات؛ لم يتم إخفاء نتائج جزئية."/></PageFrame>;
    profiles.push(...(data ?? []));
  }
  const [
    { data: branchRows },
    { data: warehouseRows },
    { data: roleRows, error: roleError },
    { data: rolePermissionRows, error: rolePermissionError },
    { data: permissionRows, error: permissionError },
    { data: overrideRows, error: overrideError },
  ] = await Promise.all([
    admin.from('branches').select('id,name').eq('active', true).order('name'),
    admin.from('warehouses').select('id,branch_id,name').eq('active', true).order('name'),
    admin.from('access_roles').select('id,system_role'),
    admin.from('access_role_permissions').select('role_id,permission_key'),
    admin.from('access_permissions').select('key,label'),
    admin.from('employee_permission_overrides').select('profile_id,permission_key,allowed'),
  ]);
  const permissionsAvailable = !roleError && !rolePermissionError && !permissionError && !overrideError;
  const branches = (branchRows ?? []).map((branch) => ({ id: branch.id, name: branch.name }));
  const warehouses = (warehouseRows ?? []).map((warehouse) => ({ id: warehouse.id, branchId: warehouse.branch_id, name: warehouse.name }));
  const permissionKeysByRole = new Map<string, string[]>();
  for (const assignment of rolePermissionRows ?? []) {
    const keys = permissionKeysByRole.get(assignment.role_id) ?? [];
    keys.push(assignment.permission_key);
    permissionKeysByRole.set(assignment.role_id, keys);
  }
  const permissionLabels = new Map((permissionRows ?? []).map((permission) => [permission.key, permission.label]));
  const deniedPermissionsByEmployee = new Map<string, Set<string>>();
  for (const override of overrideRows ?? []) {
    if (override.allowed) continue;
    const denied = deniedPermissionsByEmployee.get(override.profile_id) ?? new Set<string>();
    denied.add(override.permission_key);
    deniedPermissionsByEmployee.set(override.profile_id, denied);
  }
  const profileById = new Map(profiles.map((item) => [item.id, item]));
  const employees = authUsers.flatMap((authUser) => {
    const employeeProfile = profileById.get(authUser.id);
    const disabled = authUser.app_metadata?.dream_employee_status === 'disabled' || Boolean(authUser.banned_until && new Date(authUser.banned_until) > new Date());
    if (!employeeProfile || (employeeProfile.role === 'customer' && !disabled) || employeeProfile.role === 'super_admin') return [];
    const role = disabled ? String(authUser.app_metadata?.dream_previous_role ?? 'موظف') : employeeProfile.role;
    const assignedRoleIds = (roleRows ?? []).filter((item) => item.system_role === role).map((item) => item.id);
    if (employeeProfile.custom_role_id) assignedRoleIds.push(employeeProfile.custom_role_id);
    const deniedPermissions = deniedPermissionsByEmployee.get(authUser.id) ?? new Set<string>();
    const permissions = permissionsAvailable
      ? [...new Set(assignedRoleIds.flatMap((roleId) => permissionKeysByRole.get(roleId) ?? []))]
        .filter((key) => !deniedPermissions.has(key))
        .map((key) => permissionLabels.get(key) ?? key)
        .sort((a, b) => a.localeCompare(b, 'ar'))
      : [];
    return [{ id: authUser.id, email: authUser.email ?? '', fullName: employeeProfile.full_name ?? '', role, permissions, createdAt: employeeProfile.created_at, lastSignInAt: authUser.last_sign_in_at ?? null, disabled, jobTitle: employeeProfile.job_title ?? '', branchId: employeeProfile.branch_id ?? null, warehouseId: employeeProfile.assigned_warehouse_id ?? null }];
  }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));
  return <PageFrame title="الموظفون" description="دعوة الموظفين وإدارة الأدوار المحددة مسبقاً وحالة الوصول."><EmployeeManagement employees={employees} branches={branches} warehouses={warehouses} permissionsAvailable={permissionsAvailable}/></PageFrame>;
}
