-- Merchant access is based on authentication and account ownership, not a review state.
-- Keep historical status/review columns intact; they are no longer authorization gates.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_name text := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'business_name'), ''), '');
  account_type text := case
    when new.raw_user_meta_data ->> 'business_type' in ('wholesale','wholesale_wholesaler','distributor','shop')
      then new.raw_user_meta_data ->> 'business_type'
    else ''
  end;
begin
  insert into public.profiles(id, full_name, phone, role)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'تاجر'
    ),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), ''),
    'customer'::public.app_role
  )
  on conflict (id) do nothing;

  insert into public.business_accounts(profile_id, business_name, business_type, city, status, tier_id)
  values (
    new.id,
    account_name,
    account_type,
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'city', '')), ''),
    'new'::public.business_status,
    null
  )
  on conflict (profile_id) do nothing;

  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Existing customers without a merchant record receive one without altering old records.
insert into public.business_accounts(profile_id, business_name, business_type, city, status, tier_id)
select
  profile.id,
  coalesce(nullif(btrim(auth_user.raw_user_meta_data ->> 'business_name'), ''), ''),
  case
    when auth_user.raw_user_meta_data ->> 'business_type' in ('wholesale','wholesale_wholesaler','distributor','shop')
      then auth_user.raw_user_meta_data ->> 'business_type'
    else ''
  end,
  nullif(btrim(coalesce(auth_user.raw_user_meta_data ->> 'city', '')), ''),
  'new'::public.business_status,
  null
from public.profiles profile
join auth.users auth_user on auth_user.id = profile.id
where profile.role = 'customer'::public.app_role
  and not exists (
    select 1 from public.business_accounts account where account.profile_id = profile.id
  )
on conflict (profile_id) do nothing;

drop policy if exists "tiers approved read" on public.customer_tiers;
create policy "active tiers visible to assigned customers and staff"
on public.customer_tiers for select to authenticated
using (
  active
  and (
    (select private.has_role(array['owner','admin']::public.app_role[]))
    or exists (
      select 1
      from public.business_accounts account
      where account.profile_id = (select auth.uid())
        and account.tier_id = customer_tiers.id
    )
  )
);

drop policy if exists "approved customer reads own price lists" on public.price_lists;
drop policy if exists "active customer price lists" on public.price_lists;
create policy "customers read only their active price lists"
on public.price_lists for select to authenticated
using (
  active
  and (
    (select private.has_role(array['owner','admin','finance']::public.app_role[]))
    or exists (
      select 1
      from public.business_accounts account
      where account.profile_id = (select auth.uid())
        and (
          price_lists.business_account_id = account.id
          or (price_lists.tier_id is not null and price_lists.tier_id = account.tier_id)
        )
    )
  )
);

drop policy if exists "price read approved" on public.product_prices;
drop policy if exists "approved customer reads scoped product prices" on public.product_prices;
create policy "customers read only their active product prices"
on public.product_prices for select to authenticated
using (
  active
  and valid_from <= now()
  and (valid_until is null or valid_until > now())
  and exists (
    select 1
    from public.price_lists price_list
    where price_list.id = product_prices.price_list_id
      and price_list.active
      and (
        (select private.has_role(array['owner','admin','finance']::public.app_role[]))
        or exists (
          select 1
          from public.business_accounts account
          where account.profile_id = (select auth.uid())
            and (
              price_list.business_account_id = account.id
              or (price_list.tier_id is not null and price_list.tier_id = account.tier_id)
            )
        )
      )
  )
);

drop policy if exists "approved business creates own orders" on public.orders;
create policy "business customers create own orders"
on public.orders for insert to authenticated
with check (
  exists (
    select 1
    from public.business_accounts account
    where account.id = business_account_id
      and account.profile_id = (select auth.uid())
  )
);

drop policy if exists "approved business creates own order items" on public.order_items;
create policy "business customers create own order items"
on public.order_items for insert to authenticated
with check (
  exists (
    select 1
    from public.orders customer_order
    join public.business_accounts account on account.id = customer_order.business_account_id
    where customer_order.id = order_id
      and account.profile_id = (select auth.uid())
  )
);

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
  select
    product.id,
    product.sku,
    product.name,
    requested.quantity,
    product.min_order_qty,
    coalesce(current_price.unit_price, product.public_price),
    (coalesce(current_price.unit_price, product.public_price) * requested.quantity)::numeric(14,2)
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
    select
      product.id as product_id,
      product.sku,
      product.name,
      requested.quantity,
      coalesce(current_price.unit_price, product.public_price) as unit_price
    from requested
    join public.products product on product.id = requested.product_id
      and product.active and requested.quantity >= product.min_order_qty
    left join lateral (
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
    ) current_price on true
    where coalesce(current_price.unit_price, product.public_price) is not null
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'sku_snapshot', sku, 'name_snapshot', name,
    'quantity', quantity, 'unit_price', unit_price,
    'line_total', (unit_price * quantity)::numeric(14,2)
  ) order by product_id), '[]'::jsonb)
  into priced_count, priced_lines
  from priced;
  if priced_count <> requested_count then
    raise exception 'one or more products are unavailable, below minimum quantity, or have no active price' using errcode = '22023';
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

drop function if exists private.is_approved_customer();
