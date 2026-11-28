-- Keep confidential cost out of browser-readable and browser-writable columns.
revoke select on public.products from anon, authenticated;
grant select (id, sku, barcode, name, name_en, description, brand, category_id, active, min_order_qty, created_at, updated_at, public_price, featured) on public.products to anon, authenticated;
revoke insert, update on public.products from authenticated;
grant insert (sku, barcode, name, name_en, description, brand, category_id, active, min_order_qty, public_price, featured) on public.products to authenticated;
grant update (sku, barcode, name, name_en, description, brand, category_id, active, min_order_qty, public_price, featured, updated_at) on public.products to authenticated;

create or replace function public.update_product_cost(p_product_id uuid, p_cost_price numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role(array['owner','admin']::public.app_role[])) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_cost_price is not null and (p_cost_price < 0 or p_cost_price > 9999999999.99) then
    raise exception 'invalid cost price' using errcode = '22023';
  end if;
  update public.products set cost_price = p_cost_price, updated_at = now() where id = p_product_id;
  if not found then raise exception 'product not found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.update_product_cost(uuid, numeric) from public, anon;
grant execute on function public.update_product_cost(uuid, numeric) to authenticated;
