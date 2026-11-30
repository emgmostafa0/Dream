export const roles = [
  'super_admin', 'owner', 'admin', 'sales', 'warehouse', 'finance', 'support', 'customer',
] as const;

export type AppRole = (typeof roles)[number];

export const permissionCatalog = ['dashboard:view','products:view','products:create','products:update','products:delete','products:export','categories:view','categories:create','categories:update','categories:delete','orders:view','orders:create','orders:update','orders:approve','orders:delete','customers:view','customers:update','employees:view','employees:create','employees:update','employees:delete','branches:view','branches:create','branches:update','branches:delete','warehouses:view','warehouses:create','warehouses:update','warehouses:delete','inventory:view','inventory:update','inventory:approve','suppliers:view','suppliers:create','suppliers:update','suppliers:delete','purchases:view','purchases:create','purchases:approve','sales:view','sales:create','sales:approve','pos:view','pos:create','pos:approve','pos:delete','invoices:view','invoices:export','accounts:view','accounts:update','reports:view','reports:export','settings:update'] as const;
export type AppPermission = (typeof permissionCatalog)[number];

const rolePermissions: Record<AppRole, string[]> = {
  super_admin: ['*'],
  owner: [...permissionCatalog],
  admin: [...permissionCatalog],
  sales: ['dashboard:view','customers:view','orders:view','orders:create','orders:update','sales:view','sales:create','pos:view','pos:create','products:view','inventory:view'],
  warehouse: ['dashboard:view','products:view','products:update','orders:view','orders:update','inventory:view','inventory:update','warehouses:view'],
  finance: ['dashboard:view','orders:view','accounts:view','accounts:update','reports:view','reports:export','invoices:view','invoices:export','sales:view'],
  support: ['dashboard:view','customers:view','orders:view','products:view'],
  customer: ['account:read', 'orders:own'],
};

export function permissionsFor(role: string | null | undefined) {
  return role && role in rolePermissions ? rolePermissions[role as AppRole] : [];
}

export function isAdministrativeRole(role: string | null | undefined) {
  return role === 'super_admin' || role === 'owner' || role === 'admin' || role === 'sales' || role === 'warehouse' || role === 'finance' || role === 'support';
}

export function homePathForRole(role: string | null | undefined) {
  if (role === 'super_admin' || role === 'owner' || role === 'admin') return '/admin';
  if (role === 'sales' || role === 'warehouse' || role === 'finance' || role === 'support') return '/admin';
  if (role === 'customer') return '/account';
  return '/account';
}

export function accountTypeForRole(role: string | null | undefined) {
  if (role === 'customer') return 'customer';
  if (role === 'super_admin' || role === 'owner' || role === 'admin') return 'administrator';
  if (role && isAdministrativeRole(role)) return 'employee';
  return 'guest';
}
