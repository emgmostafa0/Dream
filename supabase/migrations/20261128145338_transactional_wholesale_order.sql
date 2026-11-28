-- Safe, atomic order submission using database-owned prices and minimum quantities.
alter table public.orders
  add column if not exists client_idempotency_key uuid;

create unique index if not exists orders_business_idempotency_key
  on public.orders (business_account_id, client_idempotency_key)
  where client_idempotency_key is not null;

grant insert on public.orders, public.order_items to authenticated;

drop policy if exists "approved business creates own orders" on public.orders;
create policy "approved business creates own orders"
on public.orders for insert to authenticated
with check (
  exists (
    select 1 from public.business_accounts account
    where account.id = business_account_id
      and account.profile_id = (select auth.uid())
      and account.status = 'approved'
  )
);

drop policy if exists "approved business creates own order items" on public.order_items;
create policy "approved business creates own order items"
on public.order_items for insert to authenticated
with check (
  exists (
    select 1
    from public.orders customer_order
    join public.business_accounts account on account.id = customer_order.business_account_id
    where customer_order.id = order_id
      and account.profile_id = (select auth.uid())
      and account.status = 'approved'
  )
);

create or replace function public.create_business_order(
  p_items jsonb,
  p_idempotency_key uuid,
  p_notes text default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  account_id uuid;
  new_order_id uuid;
  requested_count integer;
  priced_count integer;
  order_subtotal numeric(14,2);
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'invalid order items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'invalid order items' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    where item.product_id is null or item.quantity is null or item.quantity <= 0 or item.quantity > 100000
  ) then
    raise exception 'invalid order item quantity' using errcode = '22023';
  end if;
  if p_notes is not null and length(p_notes) > 2000 then
    raise exception 'order notes too long' using errcode = '22023';
  end if;

  select account.id into account_id
  from public.business_accounts as account
  where account.profile_id = (select auth.uid()) and account.status = 'approved';
  if account_id is null then
    raise exception 'approved business account required' using errcode = '42501';
  end if;

  select customer_order.id into new_order_id
  from public.orders as customer_order
  where customer_order.business_account_id = account_id
    and customer_order.client_idempotency_key = p_idempotency_key;
  if new_order_id is not null then
    return new_order_id;
  end if;

  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select count(*) into requested_count from requested;

  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select count(*) into priced_count
  from requested
  join public.products as product on product.id = requested.product_id
    and product.active and requested.quantity >= product.min_order_qty
  cross join lateral (
    select product_price.unit_price
    from public.product_prices as product_price
    join public.price_lists as price_list on price_list.id = product_price.price_list_id
    where product_price.product_id = requested.product_id
      and product_price.active and price_list.active
      and product_price.valid_from <= now()
      and (product_price.valid_until is null or product_price.valid_until > now())
      and product_price.min_qty <= requested.quantity
      and (price_list.business_account_id = account_id or price_list.tier_id = (select tier_id from public.business_accounts where id = account_id))
    order by product_price.min_qty desc, product_price.valid_from desc
    limit 1
  ) as current_price;
  if priced_count <> requested_count then
    raise exception 'one or more products are unavailable or have no matching price' using errcode = '22023';
  end if;

  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select coalesce(sum(current_price.unit_price * requested.quantity), 0)::numeric(14,2)
  into order_subtotal
  from requested
  cross join lateral (
    select product_price.unit_price
    from public.product_prices as product_price
    join public.price_lists as price_list on price_list.id = product_price.price_list_id
    where product_price.product_id = requested.product_id
      and product_price.active and price_list.active
      and product_price.valid_from <= now()
      and (product_price.valid_until is null or product_price.valid_until > now())
      and product_price.min_qty <= requested.quantity
      and (price_list.business_account_id = account_id or price_list.tier_id = (select tier_id from public.business_accounts where id = account_id))
    order by product_price.min_qty desc, product_price.valid_from desc
    limit 1
  ) as current_price;

  insert into public.orders (business_account_id, status, currency, subtotal, total, notes, client_idempotency_key)
  values (account_id, 'new', 'EGP', order_subtotal, order_subtotal, nullif(trim(p_notes), ''), p_idempotency_key)
  on conflict (business_account_id, client_idempotency_key) where client_idempotency_key is not null do nothing
  returning id into new_order_id;
  if new_order_id is null then
    select customer_order.id into new_order_id
    from public.orders as customer_order
    where customer_order.business_account_id = account_id
      and customer_order.client_idempotency_key = p_idempotency_key;
    return new_order_id;
  end if;

  insert into public.order_items (order_id, product_id, sku_snapshot, name_snapshot, quantity, unit_price, line_total)
  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select new_order_id, product.id, product.sku, product.name, requested.quantity,
    current_price.unit_price, (current_price.unit_price * requested.quantity)::numeric(14,2)
  from requested
  join public.products as product on product.id = requested.product_id
  cross join lateral (
    select product_price.unit_price
    from public.product_prices as product_price
    join public.price_lists as price_list on price_list.id = product_price.price_list_id
    where product_price.product_id = requested.product_id
      and product_price.active and price_list.active
      and product_price.valid_from <= now()
      and (product_price.valid_until is null or product_price.valid_until > now())
      and product_price.min_qty <= requested.quantity
      and (price_list.business_account_id = account_id or price_list.tier_id = (select tier_id from public.business_accounts where id = account_id))
    order by product_price.min_qty desc, product_price.valid_from desc
    limit 1
  ) as current_price;

  return new_order_id;
end;
$$;

revoke all on function public.create_business_order(jsonb, uuid, text) from public, anon;
grant execute on function public.create_business_order(jsonb, uuid, text) to authenticated;
