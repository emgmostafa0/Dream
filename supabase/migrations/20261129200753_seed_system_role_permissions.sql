-- Populate the dynamic permission engine for existing system roles.
-- Idempotent: custom role assignments and existing permission rows are preserved.
insert into public.access_role_permissions(role_id, permission_key)
select r.id, p.key
from public.access_roles r
join public.access_permissions p on
  r.system_role in ('owner', 'admin', 'super_admin')
  or (r.system_role = 'sales' and p.module in ('dashboard','products','customers','orders','sales','inventory'))
  or (r.system_role = 'warehouse' and p.module in ('dashboard','products','orders','inventory','warehouses'))
  or (r.system_role = 'finance' and p.module in ('dashboard','orders','payments','pricing','accounts','reports','invoices','sales'))
  or (r.system_role = 'support' and p.module in ('dashboard','products','customers','orders'))
where r.system_role is not null
  and (
    r.system_role in ('owner', 'admin', 'super_admin')
    or (r.system_role = 'sales' and p.key in ('dashboard:view','products:view','customers:view','customers:update','orders:view','orders:create','orders:update','sales:view','sales:create','inventory:view'))
    or (r.system_role = 'warehouse' and p.key in ('dashboard:view','products:view','products:update','orders:view','orders:update','inventory:view','inventory:update','warehouses:view'))
    or (r.system_role = 'finance' and p.key in ('dashboard:view','orders:view','accounts:view','accounts:update','reports:view','reports:export','invoices:view','invoices:export','sales:view'))
    or (r.system_role = 'support' and p.key in ('dashboard:view','products:view','customers:view','orders:view'))
  )
on conflict (role_id, permission_key) do nothing;
