-- Keep account delivery/contact details separate from each immutable order snapshot.
alter table public.orders
  add column delivery_business_name text,
  add column delivery_contact_name text,
  add column delivery_phone text,
  add column delivery_address text,
  add column delivery_city text;

alter table public.orders
  add constraint orders_delivery_snapshot_lengths check (
    (delivery_business_name is null or length(delivery_business_name) <= 160)
    and (delivery_contact_name is null or length(delivery_contact_name) <= 120)
    and (delivery_phone is null or length(delivery_phone) <= 24)
    and (delivery_address is null or length(delivery_address) <= 300)
    and (delivery_city is null or length(delivery_city) <= 100)
  );

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table private.business_order_idempotency (
  business_account_id uuid not null references public.business_accounts(id) on delete restrict,
  idempotency_key uuid not null,
  request_fingerprint text not null,
  order_id uuid not null unique references public.orders(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (business_account_id, idempotency_key)
);
revoke all on private.business_order_idempotency from public, anon, authenticated;

-- Backfill existing order keys so a retry after deployment still resolves to its
-- original order. Existing order rows and snapshots are left untouched.
insert into private.business_order_idempotency(
  business_account_id, idempotency_key, request_fingerprint, order_id
)
select customer_order.business_account_id,
  customer_order.client_idempotency_key,
  md5(jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('product_id', item.product_id, 'quantity', item.quantity) order by item.product_id)
      from public.order_items item where item.order_id = customer_order.id
    ), '[]'::jsonb),
    'notes', nullif(btrim(customer_order.notes), '')
  )::text),
  customer_order.id
from public.orders customer_order
where customer_order.client_idempotency_key is not null
on conflict (business_account_id, idempotency_key) do nothing;

-- Restrict customer writes to the checked RPC, and do not expose idempotency metadata.
revoke insert on public.orders, public.order_items from authenticated;
revoke select on public.orders from authenticated;
grant select (
  id, order_number, business_account_id, status, currency, subtotal, discount_total,
  shipping_total, total, notes, created_at, updated_at,
  delivery_business_name, delivery_contact_name, delivery_phone, delivery_address, delivery_city
) on public.orders to authenticated;

create or replace function public.update_own_business_checkout_profile(
  p_business_name text,
  p_business_type text,
  p_tax_number text,
  p_address text,
  p_city text,
  p_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  account_id uuid;
begin
  if actor_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_business_name is null or length(btrim(p_business_name)) not between 2 and 160
     or p_business_type is null
     or p_business_type not in ('wholesale','wholesale_wholesaler','distributor','shop')
     or p_address is null or length(btrim(p_address)) not between 5 and 300
     or p_city is null or length(btrim(p_city)) not between 2 and 100
     or p_phone is null or btrim(p_phone) !~ '^[+0-9][0-9+() -]{6,23}$'
     or (p_tax_number is not null and length(btrim(p_tax_number)) > 60) then
    raise exception 'incomplete or invalid checkout profile' using errcode = '22023';
  end if;

  select account.id into account_id
  from public.business_accounts account
  where account.profile_id = actor_id
  for update;
  if account_id is null then
    raise exception 'business account not found' using errcode = '42501';
  end if;

  update public.profiles
  set phone = btrim(p_phone), updated_at = now()
  where id = actor_id;
  update public.business_accounts
  set business_name = btrim(p_business_name),
      business_type = p_business_type,
      tax_number = nullif(btrim(p_tax_number), ''),
      address = btrim(p_address),
      city = btrim(p_city),
      updated_at = now()
  where id = account_id and profile_id = actor_id;
end;
$$;
revoke all on function public.update_own_business_checkout_profile(text, text, text, text, text, text) from public, anon;
grant execute on function public.update_own_business_checkout_profile(text, text, text, text, text, text) to authenticated;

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
  tier_id uuid;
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
  select account.id, account.tier_id into account_id, tier_id
  from public.business_accounts account
  where account.profile_id = (select auth.uid()) and account.status = 'approved';
  if account_id is null then
    raise exception 'approved business account required' using errcode = '42501';
  end if;

  return query
  with requested as (
    select item.product_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(product_id uuid, quantity integer)
    group by item.product_id
  )
  select product.id, product.sku, product.name, requested.quantity, product.min_order_qty,
    current_price.unit_price,
    (current_price.unit_price * requested.quantity)::numeric(14,2)
  from requested
  join public.products product on product.id = requested.product_id and product.active
  left join lateral (
    select price.unit_price
    from public.product_prices price
    join public.price_lists price_list on price_list.id = price.price_list_id
    where price.product_id = product.id
      and price.active and price_list.active
      and price.valid_from <= now()
      and (price.valid_until is null or price.valid_until > now())
      and price.min_qty <= requested.quantity
      and (price_list.business_account_id = account_id or price_list.tier_id = tier_id)
    order by (price_list.business_account_id = account_id) desc, price.min_qty desc, price.valid_from desc
    limit 1
  ) current_price on true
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
  where account.profile_id = actor_id and account.status = 'approved'
  for update;
  if account_record.id is null then
    raise exception 'approved business account required' using errcode = '42501';
  end if;
  account_id := account_record.id;
  select profile.* into profile_record from public.profiles profile where profile.id = actor_id;
  if nullif(btrim(account_record.business_name), '') is null
     or account_record.business_type is null
     or account_record.business_type not in ('wholesale','wholesale_wholesaler','distributor','shop')
     or nullif(btrim(account_record.address), '') is null
     or nullif(btrim(account_record.city), '') is null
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
    select product.id as product_id, product.sku, product.name, requested.quantity,
      current_price.unit_price
    from requested
    join public.products product on product.id = requested.product_id
      and product.active and requested.quantity >= product.min_order_qty
    cross join lateral (
      select price.unit_price
      from public.product_prices price
      join public.price_lists price_list on price_list.id = price.price_list_id
      where price.product_id = product.id
        and price.active and price_list.active
        and price.valid_from <= now()
        and (price.valid_until is null or price.valid_until > now())
        and price.min_qty <= requested.quantity
        and (price_list.business_account_id = account_id or price_list.tier_id = account_record.tier_id)
      order by (price_list.business_account_id = account_id) desc, price.min_qty desc, price.valid_from desc
      limit 1
    ) current_price
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'sku_snapshot', sku, 'name_snapshot', name,
    'quantity', quantity, 'unit_price', unit_price,
    'line_total', (unit_price * quantity)::numeric(14,2)
  ) order by product_id), '[]'::jsonb)
  into priced_count, priced_lines
  from priced;
  if priced_count <> requested_count then
    raise exception 'one or more products are unavailable, below minimum quantity, or lack a matching price' using errcode = '22023';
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
