-- Keep product prices on the product record; legacy price-list rows remain for history but no longer override checkout.
create or replace function public.delete_product_safe(p_product_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.has_role(array['owner','admin']::public.app_role[])) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.products where id = p_product_id) then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.order_items where product_id = p_product_id)
     or exists (select 1 from public.inventory_balances where product_id = p_product_id)
     or exists (select 1 from public.inventory_movements where product_id = p_product_id)
     or exists (select 1 from public.sales_invoice_items where product_id = p_product_id) then
    raise exception 'product has operational history' using errcode = '23503';
  end if;

  delete from public.product_prices where product_id = p_product_id;
  delete from public.products where id = p_product_id;
end;
$$;
revoke all on function public.delete_product_safe(uuid) from public, anon;
grant execute on function public.delete_product_safe(uuid) to authenticated;

create or replace function public.get_business_order_quote(p_items jsonb)
returns table(
  product_id uuid,
  sku text,
  name text,
  quantity integer,
  minimum_quantity integer,
  unit_price numeric,
  line_total numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  account_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100
     or exists (
       select 1 from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
       where item.product_id is null or item.quantity is null or item.quantity <= 0 or item.quantity > 100000
     ) then
    raise exception 'invalid order items' using errcode = '22023';
  end if;
  select account.id into account_id
  from public.business_accounts account
  where account.profile_id = (select auth.uid());
  if account_id is null then
    raise exception 'business account not found' using errcode = '42501';
  end if;

  return query
  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select product.id, product.sku, product.name, requested.quantity,
    product.min_order_qty, product.public_price,
    (product.public_price * requested.quantity)::numeric(14,2)
  from requested
  join public.products product on product.id = requested.product_id and product.active
  order by product.name;
end;
$$;
revoke all on function public.get_business_order_quote(jsonb) from public, anon;
grant execute on function public.get_business_order_quote(jsonb) to authenticated;

create or replace function public.create_business_order(
  p_items jsonb,
  p_idempotency_key uuid,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  account_id uuid;
  account_record public.business_accounts%rowtype;
  profile_record public.profiles%rowtype;
  new_order_id uuid;
  requested_count integer;
  priced_count integer;
  normalized_items jsonb;
  priced_lines jsonb;
  order_subtotal numeric(14,2);
  request_fingerprint text;
  stored_fingerprint text;
begin
  if actor_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'idempotency key required' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100
     or exists (
       select 1 from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
       where item.product_id is null or item.quantity is null or item.quantity <= 0 or item.quantity > 100000
     ) then
    raise exception 'invalid order items' using errcode = '22023';
  end if;
  if p_notes is not null and length(p_notes) > 2000 then
    raise exception 'order notes too long' using errcode = '22023';
  end if;

  select account.* into account_record
  from public.business_accounts account
  where account.profile_id = actor_id
  for update;
  if account_record.id is null then
    raise exception 'business account not found' using errcode = '42501';
  end if;
  account_id := account_record.id;
  select profile.* into profile_record from public.profiles profile where profile.id = actor_id;
  if nullif(btrim(account_record.business_name), '') is null
     or length(btrim(account_record.business_name)) not between 2 and 160
     or account_record.business_type is null
     or account_record.business_type not in ('wholesale','wholesale_wholesaler','distributor','shop')
     or account_record.address is null or length(btrim(account_record.address)) not between 5 and 300
     or account_record.city is null or length(btrim(account_record.city)) not between 2 and 100
     or profile_record.phone is null or btrim(profile_record.phone) !~ '^[+0-9][0-9+() -]{6,23}$' then
    raise exception 'checkout profile is incomplete' using errcode = '22023';
  end if;

  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object('product_id', product_id, 'quantity', quantity) order by product_id), '[]'::jsonb)
  into requested_count, normalized_items
  from requested;
  request_fingerprint := md5(jsonb_build_object(
    'items', normalized_items, 'notes', nullif(btrim(p_notes), '')
  )::text);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text || p_idempotency_key::text, 0));

  select request.request_fingerprint, request.order_id
  into stored_fingerprint, new_order_id
  from private.business_order_idempotency request
  where request.business_account_id = account_id and request.idempotency_key = p_idempotency_key
  for update;
  if new_order_id is not null then
    if stored_fingerprint is distinct from request_fingerprint then
      raise exception 'idempotency key reused with a different order' using errcode = '22023';
    end if;
    return new_order_id;
  end if;

  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  ), priced as (
    select product.id as product_id, product.sku, product.name,
      requested.quantity, product.public_price as unit_price
    from requested
    join public.products product on product.id = requested.product_id and product.active
      and requested.quantity >= product.min_order_qty
    where product.public_price is not null
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'sku_snapshot', sku, 'name_snapshot', name,
    'quantity', quantity, 'unit_price', unit_price,
    'line_total', (unit_price * quantity)::numeric(14,2)
  ) order by product_id), '[]'::jsonb)
  into priced_count, priced_lines
  from priced;
  if priced_count <> requested_count then
    raise exception 'one or more products are unavailable, below minimum quantity, or have no product price' using errcode = '22023';
  end if;
  select coalesce(sum((entry.value ->> 'line_total')::numeric), 0)::numeric(14,2)
  into order_subtotal from jsonb_array_elements(priced_lines) as entry(value);

  insert into public.orders(
    business_account_id, status, currency, subtotal, total, notes, client_idempotency_key,
    delivery_business_name, delivery_contact_name, delivery_phone, delivery_address, delivery_city
  ) values (
    account_id, 'new', 'EGP', order_subtotal, order_subtotal, nullif(btrim(p_notes), ''), p_idempotency_key,
    btrim(account_record.business_name), btrim(profile_record.full_name), btrim(profile_record.phone),
    btrim(account_record.address), btrim(account_record.city)
  ) returning id into new_order_id;

  insert into public.order_items(order_id, product_id, sku_snapshot, name_snapshot, quantity, unit_price, line_total)
  select new_order_id, line.product_id, line.sku_snapshot, line.name_snapshot,
    line.quantity, line.unit_price, line.line_total
  from jsonb_to_recordset(priced_lines) as line(
    product_id uuid, sku_snapshot text, name_snapshot text,
    quantity integer, unit_price numeric, line_total numeric
  );

  insert into private.business_order_idempotency(business_account_id, idempotency_key, request_fingerprint, order_id)
  values (account_id, p_idempotency_key, request_fingerprint, new_order_id);
  insert into public.audit_log(actor_id, action, entity_type, entity_id, details)
  values (actor_id, 'create_business_order', 'order', new_order_id,
    jsonb_build_object('order_number', (select order_number from public.orders where id = new_order_id), 'total', order_subtotal));
  return new_order_id;
end;
$$;
revoke all on function public.create_business_order(jsonb, uuid, text) from public, anon;
grant execute on function public.create_business_order(jsonb, uuid, text) to authenticated;
