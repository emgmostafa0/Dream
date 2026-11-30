-- Make the reviewed cart quote part of the atomic order check.
drop function if exists public.create_business_order(jsonb, uuid, text);

create function public.create_business_order(
  p_items jsonb,
  p_idempotency_key uuid,
  p_expected_quote jsonb,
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
  expected_count integer;
  priced_count integer;
  expected_quote jsonb;
  current_quote jsonb;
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
  if p_expected_quote is null or jsonb_typeof(p_expected_quote) is distinct from 'array'
     or jsonb_array_length(p_expected_quote) = 0 or jsonb_array_length(p_expected_quote) > 100
     or exists (
       select 1 from jsonb_to_recordset(p_expected_quote) as line(product_id uuid, quantity integer, minimum_quantity integer, unit_price numeric)
       where line.product_id is null or line.quantity is null or line.quantity <= 0
         or line.quantity > 100000 or line.minimum_quantity is null or line.minimum_quantity <= 0
         or line.unit_price is null or line.unit_price < 0
     ) then
    raise exception 'invalid expected order quote' using errcode = '22023';
  end if;

  select account.* into account_record
  from public.business_accounts account
  where account.profile_id = actor_id
  for update;
  if account_record.id is null then
    raise exception 'business account not found' using errcode = '42501';
  end if;
  account_id := account_record.id;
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
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'quantity', quantity, 'minimum_quantity', minimum_quantity, 'unit_price', unit_price
  ) order by product_id), '[]'::jsonb)
  into expected_count, expected_quote
  from jsonb_to_recordset(p_expected_quote) as line(product_id uuid, quantity integer, minimum_quantity integer, unit_price numeric);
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
  ), priced as (
    select product.id as product_id, product.sku, product.name,
      requested.quantity, product.min_order_qty as minimum_quantity, product.public_price as unit_price
    from requested
    join public.products product on product.id = requested.product_id and product.active
      and requested.quantity >= product.min_order_qty
    where product.public_price is not null
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'sku_snapshot', sku, 'name_snapshot', name,
    'quantity', quantity, 'unit_price', unit_price,
    'line_total', (unit_price * quantity)::numeric(14,2)
  ) order by product_id), '[]'::jsonb),
  coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'quantity', quantity, 'minimum_quantity', minimum_quantity, 'unit_price', unit_price
  ) order by product_id), '[]'::jsonb)
  into priced_count, priced_lines, current_quote
  from priced;
  if priced_count <> requested_count then
    raise exception 'one or more products are unavailable, below minimum quantity, or have no product price' using errcode = '22023';
  end if;
  if expected_count <> priced_count or expected_quote is distinct from current_quote then
    raise exception 'order quote changed; review the current prices and quantities' using errcode = '22023';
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
revoke all on function public.create_business_order(jsonb, uuid, jsonb, text) from public, anon;
grant execute on function public.create_business_order(jsonb, uuid, jsonb, text) to authenticated;