-- Repair installations where the warehouse identity migration was recorded
-- without the column being present in the live schema.
alter table public.warehouses
  add column if not exists code text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'warehouses_branch_required'
      and conrelid = 'public.warehouses'::regclass
  ) then
    alter table public.warehouses
      add constraint warehouses_branch_required
      check (branch_id is not null) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'warehouses_code_format'
      and conrelid = 'public.warehouses'::regclass
  ) then
    alter table public.warehouses
      add constraint warehouses_code_format
      check (code is null or code ~ '^[A-Z0-9][A-Z0-9_-]{0,29}$') not valid;
  end if;
end;
$$;

create unique index if not exists warehouses_code_unique
  on public.warehouses (upper(code))
  where code is not null;

create index if not exists warehouses_branch_active_name_idx
  on public.warehouses (branch_id, active, name);

comment on column public.warehouses.code is 'Unique operational identifier for a warehouse.';

notify pgrst, 'reload schema';
