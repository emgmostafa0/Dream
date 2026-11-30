drop policy if exists "staff branch management" on public.branches;
create policy "branch admin manage" on public.branches for all to authenticated
using (private.has_role(array['owner','admin']::public.app_role[]))
with check (private.has_role(array['owner','admin']::public.app_role[]));
create policy "branch assigned staff read" on public.branches for select to authenticated
using (
  private.has_role(array['owner','admin']::public.app_role[])
  or id = (select p.branch_id from public.profiles p where p.id = (select auth.uid()))
  or manager_profile_id = (select auth.uid())
);

drop policy if exists "staff warehouse management" on public.warehouses;
create policy "warehouse admin manage" on public.warehouses for all to authenticated
using (private.has_role(array['owner','admin']::public.app_role[]))
with check (private.has_role(array['owner','admin']::public.app_role[]));
create policy "assigned warehouse staff read" on public.warehouses for select to authenticated
using (
  private.has_role(array['owner','admin']::public.app_role[])
  or (
    private.has_role(array['warehouse','sales']::public.app_role[])
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (p.assigned_warehouse_id = warehouses.id or p.branch_id = warehouses.branch_id)
    )
  )
);

drop policy if exists "staff inventory read" on public.inventory_balances;
create policy "branch scoped inventory read" on public.inventory_balances for select to authenticated
using (
  private.has_role(array['owner','admin']::public.app_role[])
  or (
    private.has_role(array['warehouse','sales']::public.app_role[])
    and exists (
      select 1 from public.warehouses w join public.profiles p on p.id = (select auth.uid())
      where w.id = inventory_balances.warehouse_id
        and (p.assigned_warehouse_id = w.id or p.branch_id = w.branch_id)
    )
  )
);

drop policy if exists "staff inventory movement read" on public.inventory_movements;
create policy "branch scoped inventory movement read" on public.inventory_movements for select to authenticated
using (
  private.has_role(array['owner','admin']::public.app_role[])
  or (
    private.has_role(array['warehouse']::public.app_role[])
    and exists (
      select 1 from public.warehouses w join public.profiles p on p.id = (select auth.uid())
      where w.id = inventory_movements.warehouse_id
        and (p.assigned_warehouse_id = w.id or p.branch_id = w.branch_id)
    )
  )
);
