export const roles = [
  'super_admin', 'owner', 'admin', 'sales', 'warehouse', 'finance', 'support', 'customer',
] as const;

export type AppRole = (typeof roles)[number];

const rolePermissions: Record<AppRole, string[]> = {
  super_admin: ['*'],
  owner: ['admin:read', 'products:write', 'categories:write', 'pricing:write', 'customers:write', 'orders:write', 'payments:write', 'inventory:read', 'audit:read'],
  admin: ['admin:read', 'products:write', 'categories:write', 'pricing:write', 'customers:write', 'orders:write', 'payments:write', 'inventory:read', 'audit:read'],
  sales: ['admin:read', 'customers:read', 'orders:read', 'orders:write'],
  warehouse: ['admin:read', 'products:write', 'orders:read', 'inventory:read'],
  finance: ['admin:read', 'pricing:write', 'orders:read', 'payments:write'],
  support: ['admin:read', 'customers:read', 'orders:read'],
  customer: ['account:read', 'orders:own'],
};

export function permissionsFor(role: string | null | undefined) {
  return role && role in rolePermissions ? rolePermissions[role as AppRole] : [];
}

export function isAdministrativeRole(role: string | null | undefined) {
  return role === 'super_admin' || role === 'owner' || role === 'admin' || role === 'sales' || role === 'warehouse' || role === 'finance' || role === 'support';
}
