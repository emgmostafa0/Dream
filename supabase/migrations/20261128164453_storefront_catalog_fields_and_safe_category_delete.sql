alter table public.categories
  add column description text,
  add column image_path text,
  add column sort_order integer not null default 0;
create index categories_active_order on public.categories(active, sort_order, name);

alter table public.products
  add column public_price numeric(12,2) check (public_price is null or public_price >= 0),
  add column cost_price numeric(12,2) check (cost_price is null or cost_price >= 0),
  add column featured boolean not null default false;
create index products_active_featured_created on public.products(active, featured, created_at desc);

alter table public.branches
  add column code text,
  add column phone text,
  add column manager_profile_id uuid references public.profiles(id) on delete set null;
create unique index branches_code_unique on public.branches(code) where code is not null;

alter table public.profiles
  add column job_title text,
  add column branch_id uuid references public.branches(id) on delete set null,
  add column assigned_warehouse_id uuid references public.warehouses(id) on delete set null;
create index profiles_branch_id on public.profiles(branch_id) where branch_id is not null;
create index profiles_assigned_warehouse_id on public.profiles(assigned_warehouse_id) where assigned_warehouse_id is not null;

-- Allow store managers to upload category artwork while keeping arbitrary paths private.
drop policy if exists "storefront media staff insert" on storage.objects;
drop policy if exists "storefront media staff update" on storage.objects;
drop policy if exists "storefront media staff delete" on storage.objects;
create policy "storefront media staff insert" on storage.objects for insert to authenticated
with check (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] in ('banners','categories') and (select private.has_role(array['owner','admin']::public.app_role[])));
create policy "storefront media staff update" on storage.objects for update to authenticated
using (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] in ('banners','categories') and (select private.has_role(array['owner','admin']::public.app_role[])))
with check (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] in ('banners','categories') and (select private.has_role(array['owner','admin']::public.app_role[])));
create policy "storefront media staff delete" on storage.objects for delete to authenticated
using (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] in ('banners','categories') and (select private.has_role(array['owner','admin']::public.app_role[])));

create or replace function public.delete_category_safe(p_category_id uuid, p_move_to_category_id uuid default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  parent_category_id uuid;
begin
  if not (select private.has_role(array['owner','admin']::public.app_role[])) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  select parent_id into parent_category_id from public.categories where id = p_category_id for update;
  if not found then raise exception 'category not found' using errcode = 'P0002'; end if;
  if p_move_to_category_id = p_category_id then raise exception 'target must differ from source' using errcode = '22023'; end if;
  if p_move_to_category_id is not null and not exists (select 1 from public.categories where id = p_move_to_category_id) then
    raise exception 'target category not found' using errcode = '23503';
  end if;
  if p_move_to_category_id is not null and exists (
    with recursive descendants(id) as (
      select id from public.categories where parent_id = p_category_id
      union all select child.id from public.categories child join descendants d on child.parent_id = d.id
    ) select 1 from descendants where id = p_move_to_category_id
  ) then raise exception 'target cannot be a descendant of source' using errcode = '22023'; end if;
  if exists (select 1 from public.products where category_id = p_category_id) and p_move_to_category_id is null then
    raise exception 'products are assigned to category; choose a destination category' using errcode = '23503';
  end if;
  if exists (select 1 from public.categories where parent_id = p_category_id) and p_move_to_category_id is null then
    raise exception 'category has child categories; choose a destination category' using errcode = '23503';
  end if;
  if p_move_to_category_id is not null then
    update public.products set category_id = p_move_to_category_id where category_id = p_category_id;
    update public.categories set parent_id = parent_category_id where parent_id = p_category_id;
  end if;
  delete from public.categories where id = p_category_id;
end;
$$;
revoke all on function public.delete_category_safe(uuid, uuid) from public, anon;
grant execute on function public.delete_category_safe(uuid, uuid) to authenticated;
