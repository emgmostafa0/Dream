create table public.access_roles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9_]{1,48}$'),
  name text not null check (length(btrim(name)) between 2 and 80),
  description text,
  system_role public.app_role,
  protected boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.access_permissions (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*:(view|create|update|delete|approve|export)$'),
  module text not null,
  action text not null,
  label text not null
);

create table public.access_role_permissions (
  role_id uuid not null references public.access_roles(id) on delete cascade,
  permission_key text not null references public.access_permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.employee_permission_overrides (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null references public.access_permissions(key) on delete cascade,
  allowed boolean not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (profile_id, permission_key)
);

alter table public.profiles add column custom_role_id uuid references public.access_roles(id) on delete restrict;
create index profiles_custom_role_id_idx on public.profiles(custom_role_id) where custom_role_id is not null;
create index employee_permission_overrides_key_idx on public.employee_permission_overrides(permission_key, allowed);

insert into public.access_permissions(key,module,action,label) values
('dashboard:view','dashboard','view','عرض لوحة التحكم'),
('products:view','products','view','عرض المنتجات'),('products:create','products','create','إضافة المنتجات'),('products:update','products','update','تعديل المنتجات'),('products:delete','products','delete','حذف المنتجات'),('products:export','products','export','تصدير المنتجات'),
('categories:view','categories','view','عرض الأقسام'),('categories:create','categories','create','إضافة الأقسام'),('categories:update','categories','update','تعديل الأقسام'),('categories:delete','categories','delete','حذف الأقسام'),
('orders:view','orders','view','عرض الطلبات'),('orders:create','orders','create','إنشاء الطلبات'),('orders:update','orders','update','تعديل الطلبات'),('orders:approve','orders','approve','اعتماد الطلبات'),('orders:delete','orders','delete','إلغاء الطلبات'),
('customers:view','customers','view','عرض العملاء والتجار'),('customers:update','customers','update','إدارة العملاء والتجار'),
('employees:view','employees','view','عرض الموظفين'),('employees:create','employees','create','إضافة الموظفين'),('employees:update','employees','update','تعديل الموظفين'),('employees:delete','employees','delete','أرشفة الموظفين'),
('branches:view','branches','view','عرض الفروع'),('branches:create','branches','create','إضافة الفروع'),('branches:update','branches','update','تعديل الفروع'),('branches:delete','branches','delete','أرشفة الفروع'),
('warehouses:view','warehouses','view','عرض المخازن'),('warehouses:create','warehouses','create','إضافة المخازن'),('warehouses:update','warehouses','update','تعديل المخازن'),('warehouses:delete','warehouses','delete','أرشفة المخازن'),
('inventory:view','inventory','view','عرض المخزون'),('inventory:update','inventory','update','تسوية المخزون'),('inventory:approve','inventory','approve','اعتماد الجرد'),
('suppliers:view','suppliers','view','عرض الموردين'),('suppliers:create','suppliers','create','إضافة الموردين'),('suppliers:update','suppliers','update','تعديل الموردين'),('suppliers:delete','suppliers','delete','حذف الموردين'),
('purchases:view','purchases','view','عرض المشتريات'),('purchases:create','purchases','create','إنشاء المشتريات'),('purchases:approve','purchases','approve','اعتماد المشتريات'),
('sales:view','sales','view','عرض المبيعات'),('sales:create','sales','create','إنشاء المبيعات'),('sales:approve','sales','approve','اعتماد المبيعات'),('invoices:view','invoices','view','عرض الفواتير'),('invoices:export','invoices','export','تصدير الفواتير'),
('accounts:view','accounts','view','عرض الحسابات والخزائن'),('accounts:update','accounts','update','إدارة الحسابات والخزائن'),('reports:view','reports','view','عرض التقارير'),('reports:export','reports','export','تصدير التقارير'),('settings:update','settings','update','إدارة إعدادات النظام')
on conflict (key) do nothing;

insert into public.access_roles(slug,name,description,system_role,protected)
select role::text, role::text, 'دور نظام متوافق مع الصلاحيات الحالية', role, true
from unnest(enum_range(null::public.app_role)) as role
on conflict (slug) do nothing;

insert into public.access_role_permissions(role_id,permission_key)
select r.id,p.key from public.access_roles r cross join public.access_permissions p where r.system_role='super_admin'
on conflict do nothing;

alter table public.access_roles enable row level security;
alter table public.access_permissions enable row level security;
alter table public.access_role_permissions enable row level security;
alter table public.employee_permission_overrides enable row level security;
revoke all on public.access_roles,public.access_permissions,public.access_role_permissions,public.employee_permission_overrides from public,anon,authenticated;
grant select,insert,update,delete on public.access_roles,public.access_role_permissions to authenticated;
grant select on public.access_permissions to authenticated;
grant select,insert,update,delete on public.employee_permission_overrides to authenticated;

create or replace function public.has_permission(required_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id=p.id
    where p.id=(select auth.uid())
      and p.role <> 'customer'::public.app_role
      and (u.banned_until is null or u.banned_until <= now())
      and coalesce(u.raw_app_meta_data->>'dream_employee_status','active') <> 'disabled'
      and (
        p.role='super_admin'::public.app_role
        or exists (select 1 from public.access_role_permissions rp join public.access_roles r on r.id=rp.role_id where rp.permission_key=required_permission and (r.system_role=p.role or r.id=p.custom_role_id))
      )
      and coalesce((select o.allowed from public.employee_permission_overrides o where o.profile_id=p.id and o.permission_key=required_permission),true)
  )
$$;
revoke all on function public.has_permission(text) from public,anon;
grant execute on function public.has_permission(text) to authenticated;

create policy "roles visible to managers" on public.access_roles for select to authenticated using ((select private.has_role(array['owner','admin']::public.app_role[])));
create policy "roles editable by super admin" on public.access_roles for all to authenticated using ((select private.has_role(array['super_admin']::public.app_role[]))) with check ((select private.has_role(array['super_admin']::public.app_role[])) and not protected);
create policy "permissions visible to managers" on public.access_permissions for select to authenticated using ((select private.has_role(array['owner','admin']::public.app_role[])));
create policy "role permissions visible to managers" on public.access_role_permissions for select to authenticated using ((select private.has_role(array['owner','admin']::public.app_role[])));
create policy "role permissions editable by super admin" on public.access_role_permissions for all to authenticated using ((select private.has_role(array['super_admin']::public.app_role[]))) with check ((select private.has_role(array['super_admin']::public.app_role[])));
create policy "employee overrides visible to managers" on public.employee_permission_overrides for select to authenticated using ((profile_id=(select auth.uid())) or (select private.has_role(array['owner','admin']::public.app_role[])));
create policy "employee overrides editable by super admin" on public.employee_permission_overrides for all to authenticated using ((select private.has_role(array['super_admin']::public.app_role[]))) with check ((select private.has_role(array['super_admin']::public.app_role[])) and profile_id <> (select auth.uid()));

drop policy if exists "profiles self or staff read" on public.profiles;
create policy "profiles self or authorized staff read" on public.profiles for select to authenticated using (id=(select auth.uid()) or private.has_role(array['owner','admin']::public.app_role[]));
create policy "profiles role assignment super admin" on public.profiles for update to authenticated using ((select private.has_role(array['super_admin']::public.app_role[])) and role <> 'super_admin'::public.app_role) with check (role <> 'super_admin'::public.app_role);
