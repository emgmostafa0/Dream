-- Checkout payment choices, shipping fees, coupon validation, proof uploads, and order tracking.

create table public.checkout_payment_settings (
  id boolean primary key default true check (id),
  instapay_account text,
  vodafone_cash_number text,
  office_phone text,
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  cash_on_delivery_enabled boolean not null default true,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
insert into public.checkout_payment_settings(id) values (true) on conflict (id) do nothing;
alter table public.checkout_payment_settings enable row level security;
revoke all on public.checkout_payment_settings from anon, authenticated;
grant select on public.checkout_payment_settings to anon, authenticated;
grant update on public.checkout_payment_settings to authenticated;
create policy "checkout payment settings are public" on public.checkout_payment_settings
  for select to authenticated using (id);
create policy "checkout payment settings staff update" on public.checkout_payment_settings
  for update to authenticated using ((select private.has_role(array['owner','admin','finance']::public.app_role[])))
  with check ((select private.has_role(array['owner','admin','finance']::public.app_role[])));

create table public.discount_coupons (
  code text primary key check (code = upper(btrim(code)) and code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_type text not null check (discount_type in ('percent','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  min_subtotal numeric(12,2) not null default 0 check (min_subtotal >= 0),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  redemption_count integer not null default 0 check (redemption_count >= 0),
  active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until > valid_from),
  check (discount_type <> 'percent' or discount_value <= 100)
);
alter table public.discount_coupons enable row level security;
revoke all on public.discount_coupons from anon, authenticated;
grant select, insert, update, delete on public.discount_coupons to authenticated;
create policy "checkout coupons staff manage" on public.discount_coupons for all to authenticated
  using ((select private.has_role(array['owner','admin','finance']::public.app_role[])))
  with check ((select private.has_role(array['owner','admin','finance']::public.app_role[])));

alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists payment_method text;

create table public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  note text,
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index order_status_events_order_idx on public.order_status_events(order_id, created_at);
alter table public.order_status_events enable row level security;
revoke all on public.order_status_events from anon, authenticated;
grant select on public.order_status_events to authenticated;
create policy "order status history owner or staff read" on public.order_status_events for select to authenticated
  using (
    exists (select 1 from public.orders o join public.business_accounts a on a.id=o.business_account_id where o.id=order_id and a.profile_id=(select auth.uid()))
    or (select private.has_role(array['owner','admin','sales','finance','warehouse','support']::public.app_role[]))
  );

insert into public.order_status_events(order_id, status, note, actor_id)
select o.id, o.status, 'Ã˜ÂªÃ™â€¦ Ã˜ÂªÃ™ÂÃ˜Â¹Ã™Å Ã™â€ž Ã˜Â³Ã˜Â¬Ã™â€ž Ã˜ÂªÃ˜ÂªÃ˜Â¨Ã˜Â¹ Ã˜Â§Ã™â€žÃ˜Â·Ã™â€žÃ˜Â¨', a.profile_id
from public.orders o join public.business_accounts a on a.id=o.business_account_id
where not exists (select 1 from public.order_status_events event where event.order_id=o.id);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('order-payment-proofs', 'order-payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=5242880, allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy "customer uploads own order payment proofs" on storage.objects for insert to authenticated
  with check (bucket_id='order-payment-proofs' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "customer removes only unattached own payment proofs" on storage.objects for delete to authenticated
  using (bucket_id='order-payment-proofs' and (storage.foldername(name))[1]=(select auth.uid())::text
    and not exists (select 1 from public.payments p where p.receipt_path=name));
create policy "customer and finance read attached payment proofs" on storage.objects for select to authenticated
  using (
    bucket_id='order-payment-proofs' and (
      (select private.has_role(array['owner','admin','finance','sales','support']::public.app_role[]))
      or exists (
        select 1 from public.payments p
        join public.orders o on o.id=p.order_id
        join public.business_accounts a on a.id=o.business_account_id
        where p.receipt_path=name and a.profile_id=(select auth.uid())
      )
    )
  );

create or replace function public.preview_checkout_discount(p_code text, p_subtotal numeric)
returns table(valid boolean, discount_amount numeric, message text)
language plpgsql stable security definer set search_path = '' as $$
declare coupon public.discount_coupons%rowtype; code_value text := upper(btrim(coalesce(p_code,'')));
begin
  if (select auth.uid()) is null then raise exception 'authentication required' using errcode='42501'; end if;
  if code_value = '' then return query select true, 0::numeric, 'Ã™â€žÃ˜Â§ Ã™Å Ã™Ë†Ã˜Â¬Ã˜Â¯ Ã™Æ’Ã™Ë†Ã˜Â¯ Ã˜Â®Ã˜ÂµÃ™â€¦'; return; end if;
  if p_subtotal is null or p_subtotal < 0 then raise exception 'invalid subtotal' using errcode='22023'; end if;
  select * into coupon from public.discount_coupons c where c.code=code_value and c.active
    and c.valid_from <= now() and (c.valid_until is null or c.valid_until > now())
    and (c.max_redemptions is null or c.redemption_count < c.max_redemptions);
  if not found then return query select false, 0::numeric, 'Ã˜Â§Ã™â€žÃ™Æ’Ã™Ë†Ã˜Â¯ Ã˜ÂºÃ™Å Ã˜Â± Ã˜ÂµÃ˜Â§Ã™â€žÃ˜Â­ Ã˜Â£Ã™Ë† Ã™â€¦Ã™â€ Ã˜ÂªÃ™â€¡Ã™Å  Ã˜Â£Ã™Ë† Ã˜Â§Ã˜Â³Ã˜ÂªÃ™ÂÃ™â€ Ã™ÂÃ˜Â¯'; return; end if;
  if p_subtotal < coupon.min_subtotal then return query select false, 0::numeric, 'Ã™â€šÃ™Å Ã™â€¦Ã˜Â© Ã˜Â§Ã™â€žÃ˜Â·Ã™â€žÃ˜Â¨ Ã˜Â£Ã™â€šÃ™â€ž Ã™â€¦Ã™â€  Ã˜Â§Ã™â€žÃ˜Â­Ã˜Â¯ Ã˜Â§Ã™â€žÃ˜Â£Ã˜Â¯Ã™â€ Ã™â€° Ã™â€žÃ™â€žÃ™Æ’Ã™Ë†Ã˜Â¯'; return; end if;
  return query select true,
    least(p_subtotal, case when coupon.discount_type='percent' then round(p_subtotal*coupon.discount_value/100,2) else coupon.discount_value end),
    'Ã˜ÂªÃ™â€¦ Ã˜Â§Ã™â€žÃ˜ÂªÃ˜Â­Ã™â€šÃ™â€š Ã™â€¦Ã™â€  Ã™Æ’Ã™Ë†Ã˜Â¯ Ã˜Â§Ã™â€žÃ˜Â®Ã˜ÂµÃ™â€¦';
end;
$$;
revoke all on function public.preview_checkout_discount(text,numeric) from public, anon;
grant execute on function public.preview_checkout_discount(text,numeric) to authenticated;

-- Wrap the verified price/order RPC and add server-computed shipping, coupon, and payment rows atomically.
create or replace function public.create_business_checkout_order(
  p_items jsonb,
  p_idempotency_key uuid,
  p_expected_quote jsonb,
  p_notes text,
  p_payment_method text,
  p_coupon_code text default null
)
returns table(order_id uuid, payment_id uuid, subtotal numeric, discount_total numeric, shipping_total numeric, total numeric)
language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := (select auth.uid());
  account_id uuid;
  existing_order public.orders%rowtype;
  payment_row public.payments%rowtype;
  settings public.checkout_payment_settings%rowtype;
  coupon public.discount_coupons%rowtype;
  coupon_value text := nullif(upper(btrim(coalesce(p_coupon_code,''))), '');
  discount_value numeric(14,2) := 0;
  shipping_value numeric(14,2) := 0;
  order_total numeric(14,2);
  order_subtotal numeric(14,2);
  new_order_id uuid;
begin
  if actor_id is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_payment_method is null or p_payment_method not in ('instapay','vodafone_cash','cash_on_delivery') then
    raise exception 'invalid payment method' using errcode='22023';
  end if;
  select a.id into account_id from public.business_accounts a where a.profile_id=actor_id;
  if account_id is null then raise exception 'business account not found' using errcode='42501'; end if;

  -- Serialize retries for payment details on an order request, after the base RPC's idempotency lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor_id::text || p_idempotency_key::text || 'checkout-payment', 1));

  new_order_id := public.create_business_order(p_items,p_idempotency_key,p_expected_quote,p_notes);
  select o.* into existing_order from public.orders o where o.id=new_order_id for update;
  if existing_order.business_account_id <> account_id then raise exception 'order owner mismatch' using errcode='42501'; end if;
  if existing_order.payment_method is not null then
    if existing_order.payment_method <> p_payment_method or existing_order.coupon_code is distinct from coupon_value then
      raise exception 'checkout idempotency key reused with different payment details' using errcode='22023';
    end if;
    select p.* into payment_row from public.payments p where p.order_id=new_order_id and p.idempotency_key=p_idempotency_key;
    return query select existing_order.id, payment_row.id, existing_order.subtotal, existing_order.discount_total, existing_order.shipping_total, existing_order.total;
    return;
  end if;

  select * into settings from public.checkout_payment_settings where id=true;
  if not found then raise exception 'checkout payment settings are missing' using errcode='55000'; end if;
  if p_payment_method='instapay' and nullif(btrim(settings.instapay_account),'') is null then raise exception 'instapay is not configured' using errcode='22023'; end if;
  if p_payment_method='vodafone_cash' and nullif(btrim(settings.vodafone_cash_number),'') is null then raise exception 'vodafone cash is not configured' using errcode='22023'; end if;
  if p_payment_method='cash_on_delivery' and not settings.cash_on_delivery_enabled then raise exception 'cash on delivery is disabled' using errcode='22023'; end if;

  order_subtotal := existing_order.subtotal;
  shipping_value := settings.delivery_fee;
  if order_subtotal is null then
    raise exception 'invalid order subtotal' using errcode='22023';
  end if;
  if coupon_value is not null then
    select * into coupon from public.discount_coupons c where c.code=coupon_value for update;
    if not found or not coupon.active or coupon.valid_from > now() or (coupon.valid_until is not null and coupon.valid_until <= now())
      or (coupon.max_redemptions is not null and coupon.redemption_count >= coupon.max_redemptions)
      or order_subtotal < coupon.min_subtotal then
      raise exception 'discount code is invalid or expired' using errcode='22023';
    end if;
    discount_value := least(order_subtotal, case when coupon.discount_type='percent' then round(order_subtotal*coupon.discount_value/100,2) else coupon.discount_value end);
    update public.discount_coupons set redemption_count=redemption_count+1 where code=coupon_value;
  end if;
  order_total := (order_subtotal-discount_value+shipping_value)::numeric(14,2);
  if order_total <= 0 then
    raise exception 'order total must be greater than zero' using errcode='22023';
  end if;
  update public.orders set discount_total=discount_value, shipping_total=shipping_value, total=order_total,
    coupon_code=coupon_value, payment_method=p_payment_method, updated_at=now()
  where id=new_order_id;
  insert into public.payments(order_id, amount, method, status, idempotency_key)
  values (new_order_id, order_total, p_payment_method,
    'pending'::public.payment_status,
    p_idempotency_key)
  on conflict (idempotency_key) do nothing
  returning * into payment_row;
  if payment_row.id is null then
    select p.* into payment_row from public.payments p where p.idempotency_key=p_idempotency_key and p.order_id=new_order_id;
    if payment_row.id is null then raise exception 'payment idempotency key conflict' using errcode='23505'; end if;
  end if;
  insert into public.order_status_events(order_id,status,note,actor_id)
  values (new_order_id,existing_order.status,'Ã˜ÂªÃ™â€¦ Ã˜Â¥Ã™â€ Ã˜Â´Ã˜Â§Ã˜Â¡ Ã˜Â§Ã™â€žÃ˜Â·Ã™â€žÃ˜Â¨ Ã™Ë†Ã˜Â§Ã˜Â®Ã˜ÂªÃ™Å Ã˜Â§Ã˜Â± Ã™Ë†Ã˜Â³Ã™Å Ã™â€žÃ˜Â© Ã˜Â§Ã™â€žÃ˜Â¯Ã™ÂÃ˜Â¹',actor_id);
  insert into public.audit_log(actor_id,action,entity_type,entity_id,details)
  values (actor_id,'checkout_payment_selected','order',new_order_id,jsonb_build_object('method',p_payment_method,'shipping',shipping_value,'discount',discount_value,'coupon',coupon_value));
  return query select new_order_id,payment_row.id,order_subtotal,discount_value,shipping_value,order_total;
end;
$$;
revoke all on function public.create_business_checkout_order(jsonb,uuid,jsonb,text,text,text) from public, anon;
grant execute on function public.create_business_checkout_order(jsonb,uuid,jsonb,text,text,text) to authenticated;

create or replace function public.attach_order_payment_receipt(p_order_id uuid, p_receipt_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := (select auth.uid()); payment_id uuid;
begin
  if actor_id is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_receipt_path is null or p_receipt_path !~ ('^' || actor_id::text || '/' || p_order_id::text || '/[0-9a-f-]{8}-[0-9a-f-]{4}-[0-9a-f-]{4}-[0-9a-f-]{4}-[0-9a-f-]{12}\.(jpg|png|webp)$') then
    raise exception 'invalid payment receipt path' using errcode='22023';
  end if;
  update public.payments p set receipt_path=p_receipt_path, status='under_review'
  from public.orders o join public.business_accounts a on a.id=o.business_account_id
  where p.order_id=o.id and o.id=p_order_id and a.profile_id=actor_id
    and p.method in ('instapay','vodafone_cash') and p.status in ('pending','rejected','under_review')
    and exists (select 1 from storage.objects object where object.bucket_id='order-payment-proofs' and object.name=p_receipt_path);
  if not found then raise exception 'payment not available for receipt' using errcode='42501'; end if;
end;
$$;
revoke all on function public.attach_order_payment_receipt(uuid,text) from public, anon;
grant execute on function public.attach_order_payment_receipt(uuid,text) to authenticated;

create or replace function public.review_business_order_payment(p_payment_id uuid, p_decision public.payment_status)
returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := (select auth.uid()); order_value uuid; current_payment_status public.payment_status;
begin
  if actor_id is null or not (select private.has_role(array['owner','admin','finance']::public.app_role[])) then raise exception 'permission denied' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'invalid payment decision' using errcode='22023'; end if;
  select order_id,status into order_value,current_payment_status from public.payments where id=p_payment_id for update;
  if order_value is null or current_payment_status <> 'under_review' then raise exception 'payment is not awaiting review' using errcode='22023'; end if;
  update public.payments set status=p_decision,reviewed_by=actor_id,reviewed_at=now() where id=p_payment_id;
  if p_decision='approved' then
    update public.orders set status='confirmed',updated_at=now() where id=order_value and status in ('new','pending_review');
    if found then
      insert into public.order_status_events(order_id,status,note,actor_id) values (order_value,'confirmed','Ã˜ÂªÃ™â€¦ Ã˜Â§Ã˜Â¹Ã˜ÂªÃ™â€¦Ã˜Â§Ã˜Â¯ Ã˜Â§Ã™â€žÃ˜ÂªÃ˜Â­Ã™Ë†Ã™Å Ã™â€ž Ã™Ë†Ã˜ÂªÃ˜Â£Ã™Æ’Ã™Å Ã˜Â¯ Ã˜Â§Ã™â€žÃ˜Â·Ã™â€žÃ˜Â¨',actor_id);
    end if;
  end if;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,details)
  values (actor_id,'payment_reviewed','payment',p_payment_id,jsonb_build_object('decision',p_decision,'order_id',order_value));
end;
$$;
revoke all on function public.review_business_order_payment(uuid,public.payment_status) from public,anon;
grant execute on function public.review_business_order_payment(uuid,public.payment_status) to authenticated;

create or replace function public.update_business_order_status(p_order_id uuid, p_status public.order_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare actor_id uuid := (select auth.uid()); old_status public.order_status; order_coupon text;
begin
  if actor_id is null or not (select private.has_role(array['owner','admin','sales','warehouse','support']::public.app_role[])) then
    raise exception 'permission denied' using errcode='42501';
  end if;
  if p_note is not null and length(p_note)>500 then raise exception 'status note too long' using errcode='22023'; end if;
  select status,coupon_code into old_status,order_coupon from public.orders where id=p_order_id for update;
  if old_status is null then raise exception 'order not found' using errcode='P0002'; end if;
  if old_status=p_status then return; end if;
  if not (
    (old_status='new' and p_status in ('pending_review','confirmed','cancelled')) or
    (old_status='pending_review' and p_status in ('confirmed','cancelled')) or
    (old_status='confirmed' and p_status in ('preparing','cancelled')) or
    (old_status='preparing' and p_status='ready') or
    (old_status='ready' and p_status='shipped') or
    (old_status='shipped' and p_status='completed')
  ) then raise exception 'invalid order status transition' using errcode='22023'; end if;
  update public.orders set status=p_status, updated_at=now() where id=p_order_id;
  if p_status='cancelled' and order_coupon is not null then
    update public.discount_coupons set redemption_count=greatest(0,redemption_count-1) where code=order_coupon;
  end if;
  insert into public.order_status_events(order_id,status,note,actor_id)
  values (p_order_id,p_status,nullif(btrim(p_note),''),actor_id);
  insert into public.audit_log(actor_id,action,entity_type,entity_id,details)
  values (actor_id,'order_status_changed','order',p_order_id,jsonb_build_object('from',old_status,'to',p_status,'note',p_note));
end;
$$;
revoke all on function public.update_business_order_status(uuid,public.order_status,text) from public, anon;
grant execute on function public.update_business_order_status(uuid,public.order_status,text) to authenticated;
