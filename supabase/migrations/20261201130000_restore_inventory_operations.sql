-- Restore the inventory schema and RPCs when the migration history was
-- recorded but its statements were not applied to the live schema.
alter table public.warehouses
  add column if not exists code text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'warehouses_branch_required' and conrelid = 'public.warehouses'::regclass) then
    alter table public.warehouses add constraint warehouses_branch_required check (branch_id is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'warehouses_code_format' and conrelid = 'public.warehouses'::regclass) then
    alter table public.warehouses add constraint warehouses_code_format check (code is null or code ~ '^[A-Z0-9][A-Z0-9_-]{0,29}$') not valid;
  end if;
end;
$$;

create unique index if not exists warehouses_code_unique on public.warehouses (upper(code)) where code is not null;
create index if not exists warehouses_branch_active_name_idx on public.warehouses (branch_id, active, name);
comment on column public.warehouses.code is 'Unique operational identifier for a warehouse.';

alter table public.inventory_movements add column if not exists unit_cost numeric(14,2);
alter table public.inventory_movements add column if not exists notes text;
alter table public.inventory_movements add column if not exists idempotency_key uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'inventory_movements_unit_cost_check' and conrelid = 'public.inventory_movements'::regclass) then
    alter table public.inventory_movements add constraint inventory_movements_unit_cost_check check (unit_cost is null or unit_cost >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'inventory_movements_notes_check' and conrelid = 'public.inventory_movements'::regclass) then
    alter table public.inventory_movements add constraint inventory_movements_notes_check check (notes is null or length(notes) <= 1000);
  end if;
end;
$$;

create unique index if not exists inventory_movements_idempotency_key_unique on public.inventory_movements (idempotency_key) where idempotency_key is not null;
create index if not exists inventory_movements_warehouse_product_created_idx on public.inventory_movements (warehouse_id, product_id, created_at desc);
revoke select on public.inventory_movements from authenticated;
grant select (id, warehouse_id, product_id, quantity_delta, reason, reference_type, reference_id, created_by, notes, idempotency_key, created_at) on public.inventory_movements to authenticated;

create table if not exists public.inventory_transfers (
  id uuid primary key default gen_random_uuid(),
  source_warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  destination_warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  client_idempotency_key uuid not null unique,
  notes text check (notes is null or length(notes) <= 1000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (source_warehouse_id <> destination_warehouse_id)
);
create index if not exists inventory_transfers_source_created_idx on public.inventory_transfers (source_warehouse_id, created_at desc);
create index if not exists inventory_transfers_destination_created_idx on public.inventory_transfers (destination_warehouse_id, created_at desc);
alter table public.inventory_transfers enable row level security;
revoke all on public.inventory_transfers from public, anon, authenticated;
grant select (id, source_warehouse_id, destination_warehouse_id, product_id, quantity, notes, created_by, created_at) on public.inventory_transfers to authenticated;

drop policy if exists "branch scoped inventory transfers read" on public.inventory_transfers;
create policy "branch scoped inventory transfers read" on public.inventory_transfers for select to authenticated
using (
  public.has_permission('inventory:view')
  and exists (
    select 1 from public.warehouses source
    join public.warehouses destination on destination.id = inventory_transfers.destination_warehouse_id
    join public.profiles actor on actor.id = (select auth.uid())
    where source.id = inventory_transfers.source_warehouse_id
      and (private.has_role(array['owner','admin']::public.app_role[])
        or ((actor.assigned_warehouse_id = source.id or actor.branch_id = source.branch_id)
          and (actor.assigned_warehouse_id = destination.id or actor.branch_id = destination.branch_id)))
  )
);

drop policy if exists "branch scoped inventory read" on public.inventory_balances;
drop policy if exists "permission scoped inventory read" on public.inventory_balances;
create policy "permission scoped inventory read" on public.inventory_balances for select to authenticated
using (
  public.has_permission('inventory:view')
  and exists (
    select 1 from public.warehouses warehouse
    join public.profiles actor on actor.id = (select auth.uid())
    where warehouse.id = inventory_balances.warehouse_id
      and (private.has_role(array['owner','admin']::public.app_role[])
        or actor.assigned_warehouse_id = warehouse.id
        or actor.branch_id = warehouse.branch_id)
  )
);

drop policy if exists "branch scoped inventory movement read" on public.inventory_movements;
drop policy if exists "permission scoped inventory movement read" on public.inventory_movements;
create policy "permission scoped inventory movement read" on public.inventory_movements for select to authenticated
using (
  public.has_permission('inventory:view')
  and exists (
    select 1 from public.warehouses warehouse
    join public.profiles actor on actor.id = (select auth.uid())
    where warehouse.id = inventory_movements.warehouse_id
      and (private.has_role(array['owner','admin']::public.app_role[])
        or actor.assigned_warehouse_id = warehouse.id
        or actor.branch_id = warehouse.branch_id)
  )
);

drop policy if exists "assigned warehouse staff read" on public.warehouses;
drop policy if exists "permission scoped warehouse read" on public.warehouses;
create policy "permission scoped warehouse read" on public.warehouses for select to authenticated
using (
  (public.has_permission('warehouses:view') or public.has_permission('inventory:view') or public.has_permission('pos:view'))
  and exists (
    select 1 from public.profiles actor
    where actor.id = (select auth.uid())
      and (private.has_role(array['owner','admin']::public.app_role[])
        or actor.assigned_warehouse_id = warehouses.id
        or actor.branch_id = warehouses.branch_id)
  )
);
create or replace function public.record_inventory_adjustment(
  p_warehouse_id uuid,
  p_product_id uuid,
  p_quantity_delta integer,
  p_reason text,
  p_idempotency_key uuid,
  p_unit_cost numeric default null,
  p_notes text default null
)
returns table(movement_id uuid, quantity_after integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  warehouse_branch_id uuid;
  existing public.inventory_movements%rowtype;
  new_movement_id uuid;
  new_quantity integer;
begin
  if actor_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not public.has_permission('inventory:update') then
    raise exception 'inventory permission denied' using errcode = '42501';
  end if;
  if p_warehouse_id is null or p_product_id is null or p_idempotency_key is null
     or p_quantity_delta is null or p_quantity_delta = 0
     or abs(p_quantity_delta::bigint) > 1000000
     or p_reason is null
     or p_reason not in ('adjustment_in','adjustment_out')
     or (p_reason = 'adjustment_in' and p_quantity_delta < 0)
     or (p_reason = 'adjustment_out' and p_quantity_delta > 0)
     or (p_unit_cost is not null and (p_unit_cost < 0 or p_unit_cost > 999999999999.99))
     or (p_notes is not null and length(p_notes) > 1000) then
    raise exception 'invalid inventory adjustment' using errcode = '22023';
  end if;
  if p_reason = 'adjustment_out' and not public.has_permission('inventory:approve') then
    raise exception 'inventory decrease approval permission denied' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));
  select warehouse.branch_id into warehouse_branch_id
  from public.warehouses warehouse
  where warehouse.id = p_warehouse_id and warehouse.active and warehouse.branch_id is not null;
  if not found then
    raise exception 'active warehouse with a branch required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.products product where product.id = p_product_id and product.active) then
    raise exception 'active product required' using errcode = '22023';
  end if;
  if not private.has_role(array['owner','admin']::public.app_role[])
     and not exists (
       select 1 from public.profiles actor
       where actor.id = actor_id
         and (actor.assigned_warehouse_id = p_warehouse_id or actor.branch_id = warehouse_branch_id)
     ) then
    raise exception 'warehouse access denied' using errcode = '42501';
  end if;

  select movement.* into existing
  from public.inventory_movements movement
  where movement.idempotency_key = p_idempotency_key;
  if found then
    if existing.created_by is distinct from actor_id
       or existing.warehouse_id is distinct from p_warehouse_id
       or existing.product_id is distinct from p_product_id
       or existing.quantity_delta is distinct from p_quantity_delta
       or existing.reason is distinct from p_reason
       or existing.unit_cost is distinct from p_unit_cost
       or existing.notes is distinct from nullif(btrim(p_notes), '') then
      raise exception 'idempotency key reused with different adjustment' using errcode = '22023';
    end if;
    select balance.quantity into new_quantity
    from public.inventory_balances balance
    where balance.warehouse_id = p_warehouse_id and balance.product_id = p_product_id;
    movement_id := existing.id;
    quantity_after := new_quantity;
    return next;
    return;
  end if;

  insert into public.inventory_balances(warehouse_id, product_id, quantity)
  values (p_warehouse_id, p_product_id, 0)
  on conflict (warehouse_id, product_id) do nothing;
  select balance.quantity into new_quantity
  from public.inventory_balances balance
  where balance.warehouse_id = p_warehouse_id and balance.product_id = p_product_id
  for update;
  new_quantity := new_quantity + p_quantity_delta;
  if new_quantity < 0 then
    raise exception 'insufficient stock for adjustment' using errcode = '22023';
  end if;
  update public.inventory_balances balance
  set quantity = new_quantity, updated_at = now()
  where balance.warehouse_id = p_warehouse_id and balance.product_id = p_product_id;
  insert into public.inventory_movements(
    warehouse_id, product_id, quantity_delta, reason, reference_type, created_by,
    unit_cost, notes, idempotency_key
  ) values (
    p_warehouse_id, p_product_id, p_quantity_delta, p_reason, 'inventory_adjustment', actor_id,
    p_unit_cost, nullif(btrim(p_notes), ''), p_idempotency_key
  ) returning id into new_movement_id;
  insert into public.audit_log(actor_id, action, entity_type, entity_id, details)
  values (actor_id, 'inventory_adjustment', 'inventory_movement', new_movement_id,
    jsonb_build_object('warehouse_id', p_warehouse_id, 'product_id', p_product_id,
      'quantity_delta', p_quantity_delta, 'quantity_after', new_quantity, 'reason', p_reason));
  movement_id := new_movement_id;
  quantity_after := new_quantity;
  return next;
end;
$$;

revoke all on function public.record_inventory_adjustment(uuid, uuid, integer, text, uuid, numeric, text) from public, anon;
grant execute on function public.record_inventory_adjustment(uuid, uuid, integer, text, uuid, numeric, text) to authenticated;

create or replace function public.transfer_inventory(
  p_source_warehouse_id uuid,
  p_destination_warehouse_id uuid,
  p_product_id uuid,
  p_quantity integer,
  p_idempotency_key uuid,
  p_notes text default null
)
returns table(transfer_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  source_branch_id uuid;
  destination_branch_id uuid;
  existing public.inventory_transfers%rowtype;
  new_transfer_id uuid;
  source_quantity integer;
begin
  if actor_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not public.has_permission('inventory:update') then
    raise exception 'inventory transfer permission denied' using errcode = '42501';
  end if;
  if p_source_warehouse_id is null or p_destination_warehouse_id is null
     or p_source_warehouse_id = p_destination_warehouse_id
     or p_product_id is null or p_quantity is null or p_quantity <= 0 or p_quantity > 1000000
     or p_idempotency_key is null or (p_notes is not null and length(p_notes) > 1000) then
    raise exception 'invalid inventory transfer' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));
  select warehouse.branch_id into source_branch_id
  from public.warehouses warehouse
  where warehouse.id = p_source_warehouse_id and warehouse.active and warehouse.branch_id is not null;
  if not found then raise exception 'active source warehouse with a branch required' using errcode = '22023'; end if;
  select warehouse.branch_id into destination_branch_id
  from public.warehouses warehouse
  where warehouse.id = p_destination_warehouse_id and warehouse.active and warehouse.branch_id is not null;
  if not found then raise exception 'active destination warehouse with a branch required' using errcode = '22023'; end if;
  if not exists (select 1 from public.products product where product.id = p_product_id and product.active) then
    raise exception 'active product required' using errcode = '22023';
  end if;
  if not private.has_role(array['owner','admin']::public.app_role[])
     and not exists (
       select 1 from public.profiles actor
       where actor.id = actor_id
         and (actor.assigned_warehouse_id = p_source_warehouse_id or actor.branch_id = source_branch_id)
         and (actor.assigned_warehouse_id = p_destination_warehouse_id or actor.branch_id = destination_branch_id)
     ) then
    raise exception 'source and destination warehouse access denied' using errcode = '42501';
  end if;

  select transfer.* into existing
  from public.inventory_transfers transfer
  where transfer.client_idempotency_key = p_idempotency_key;
  if found then
    if existing.created_by is distinct from actor_id
       or existing.source_warehouse_id is distinct from p_source_warehouse_id
       or existing.destination_warehouse_id is distinct from p_destination_warehouse_id
       or existing.product_id is distinct from p_product_id
       or existing.quantity is distinct from p_quantity
       or existing.notes is distinct from nullif(btrim(p_notes), '') then
      raise exception 'idempotency key reused with different transfer' using errcode = '22023';
    end if;
    transfer_id := existing.id;
    return next;
    return;
  end if;

  insert into public.inventory_balances(warehouse_id, product_id, quantity)
  values (p_source_warehouse_id, p_product_id, 0), (p_destination_warehouse_id, p_product_id, 0)
  on conflict (warehouse_id, product_id) do nothing;
  perform balance.warehouse_id
  from public.inventory_balances balance
  where balance.product_id = p_product_id
    and balance.warehouse_id in (p_source_warehouse_id, p_destination_warehouse_id)
  order by balance.warehouse_id
  for update;
  select balance.quantity into source_quantity
  from public.inventory_balances balance
  where balance.warehouse_id = p_source_warehouse_id and balance.product_id = p_product_id;
  if source_quantity < p_quantity then
    raise exception 'insufficient source stock' using errcode = '22023';
  end if;

  insert into public.inventory_transfers(
    source_warehouse_id, destination_warehouse_id, product_id, quantity,
    client_idempotency_key, notes, created_by
  ) values (
    p_source_warehouse_id, p_destination_warehouse_id, p_product_id, p_quantity,
    p_idempotency_key, nullif(btrim(p_notes), ''), actor_id
  ) returning id into new_transfer_id;
  update public.inventory_balances balance
  set quantity = balance.quantity - p_quantity, updated_at = now()
  where balance.warehouse_id = p_source_warehouse_id and balance.product_id = p_product_id;
  update public.inventory_balances balance
  set quantity = balance.quantity + p_quantity, updated_at = now()
  where balance.warehouse_id = p_destination_warehouse_id and balance.product_id = p_product_id;
  insert into public.inventory_movements(warehouse_id, product_id, quantity_delta, reason, reference_type, reference_id, created_by, notes)
  values
    (p_source_warehouse_id, p_product_id, -p_quantity, 'transfer_out', 'inventory_transfer', new_transfer_id, actor_id, nullif(btrim(p_notes), '')),
    (p_destination_warehouse_id, p_product_id, p_quantity, 'transfer_in', 'inventory_transfer', new_transfer_id, actor_id, nullif(btrim(p_notes), ''));
  insert into public.audit_log(actor_id, action, entity_type, entity_id, details)
  values (actor_id, 'inventory_transfer', 'inventory_transfer', new_transfer_id,
    jsonb_build_object('source_warehouse_id', p_source_warehouse_id,
      'destination_warehouse_id', p_destination_warehouse_id, 'product_id', p_product_id, 'quantity', p_quantity));
  transfer_id := new_transfer_id;
  return next;
end;
$$;

revoke all on function public.transfer_inventory(uuid, uuid, uuid, integer, uuid, text) from public, anon;
grant execute on function public.transfer_inventory(uuid, uuid, uuid, integer, uuid, text) to authenticated;

notify pgrst, 'reload schema';

