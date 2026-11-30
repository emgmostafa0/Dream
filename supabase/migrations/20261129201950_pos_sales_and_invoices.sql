-- POS sales are recorded through create_pos_sale only.  The function owns
-- pricing, inventory updates and idempotency in one database transaction.
create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number bigint generated always as identity unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  customer_account_id uuid references public.business_accounts(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'completed' check (status in ('completed','cancelled','refunded')),
  payment_status text not null check (payment_status in ('paid','partial','unpaid')),
  currency char(3) not null default 'EGP',
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check (discount_total >= 0),
  total numeric(14,2) not null check (total >= 0),
  paid_total numeric(14,2) not null default 0 check (paid_total >= 0),
  balance_due numeric(14,2) not null default 0 check (balance_due >= 0),
  notes text check (notes is null or length(notes) <= 2000),
  client_idempotency_key uuid not null unique,
  idempotency_fingerprint text not null,
  created_at timestamptz not null default now(),
  check (discount_total <= subtotal),
  check (total = subtotal - discount_total),
  check (paid_total + balance_due = total)
);

create table public.sales_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  sku_snapshot text not null,
  name_snapshot text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  check (discount <= unit_price * quantity),
  check (line_total = (unit_price * quantity) - discount)
);

create table public.sales_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.sales_invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('cash','instapay','vodafone_cash','bank_transfer','card')),
  received_by uuid not null references public.profiles(id) on delete restrict,
  received_at timestamptz not null default now(),
  reference text check (reference is null or length(reference) <= 160)
);

create index sales_invoices_created_at_idx on public.sales_invoices(created_at desc);
create index sales_invoices_branch_created_idx on public.sales_invoices(branch_id, created_at desc);
create index sales_invoices_customer_created_idx on public.sales_invoices(customer_account_id, created_at desc) where customer_account_id is not null;
create index sales_invoice_items_product_idx on public.sales_invoice_items(product_id);
create index sales_invoice_payments_invoice_idx on public.sales_invoice_payments(invoice_id);

alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_items enable row level security;
alter table public.sales_invoice_payments enable row level security;
revoke all on public.sales_invoices, public.sales_invoice_items, public.sales_invoice_payments from anon, authenticated;
grant select (id, invoice_number, branch_id, warehouse_id, customer_account_id, created_by, status,
  payment_status, currency, subtotal, discount_total, total, paid_total, balance_due, notes, created_at)
  on public.sales_invoices to authenticated;
grant select on public.sales_invoice_items, public.sales_invoice_payments to authenticated;

create policy "sales invoices readable by authorized users"
on public.sales_invoices for select to authenticated
using (
  customer_account_id in (select id from public.business_accounts where profile_id = (select auth.uid()))
  or public.has_permission('sales:view')
);
create policy "sales invoice items follow invoice visibility"
on public.sales_invoice_items for select to authenticated
using (exists (select 1 from public.sales_invoices invoice where invoice.id = invoice_id));
create policy "sales invoice payments follow invoice visibility"
on public.sales_invoice_payments for select to authenticated
using (exists (select 1 from public.sales_invoices invoice where invoice.id = invoice_id));

insert into public.access_permissions(key, module, action, label) values
  ('pos:view','pos','view','فتح نقطة البيع'),
  ('pos:create','pos','create','إتمام عملية بيع'),
  ('pos:approve','pos','approve','تقديم خصم في نقطة البيع'),
  ('pos:delete','pos','delete','إلغاء عملية بيع')
on conflict (key) do nothing;

insert into public.access_role_permissions(role_id, permission_key)
select role.id, permission.key
from public.access_roles role
join public.access_permissions permission on permission.key in ('pos:view','pos:create','pos:approve','pos:delete')
where role.system_role in ('super_admin','owner','admin')
   or (role.system_role = 'sales' and permission.key in ('pos:view','pos:create'))
on conflict (role_id, permission_key) do nothing;

create or replace function public.create_pos_sale(
  p_branch_id uuid,
  p_warehouse_id uuid,
  p_customer_account_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_paid_amount numeric,
  p_idempotency_key uuid,
  p_notes text default null
)
returns table(invoice_id uuid, invoice_number bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  existing_invoice_id uuid;
  existing_created_by uuid;
  existing_fingerprint text;
  request_fingerprint text;
  requested_count integer;
  available_count integer;
  subtotal_value numeric(14,2) := 0;
  discount_value numeric(14,2) := 0;
  total_value numeric(14,2);
  balance_value numeric(14,2);
  payment_state text;
  item record;
begin
  if actor_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not public.has_permission('pos:create') then
    raise exception 'sale permission denied' using errcode = '42501';
  end if;
  if p_branch_id is null or p_warehouse_id is null or p_idempotency_key is null then
    raise exception 'branch, warehouse and idempotency key are required' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'invalid sale items' using errcode = '22023';
  end if;
  if p_payment_method not in ('cash','instapay','vodafone_cash','bank_transfer','card') or coalesce(p_paid_amount, -1) < 0 then
    raise exception 'invalid payment' using errcode = '22023';
  end if;
  if p_notes is not null and length(p_notes) > 2000 then
    raise exception 'sale notes too long' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
    where product_id is null or quantity is null or quantity <= 0 or quantity > 100000 or coalesce(discount, 0) < 0
  ) then
    raise exception 'invalid sale item' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric) where coalesce(discount, 0) > 0)
     and not public.has_permission('pos:approve') then
    raise exception 'discount permission denied' using errcode = '42501';
  end if;

  select md5(jsonb_build_object(
    'branch_id', p_branch_id,
    'warehouse_id', p_warehouse_id,
    'customer_account_id', p_customer_account_id,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('product_id', requested.product_id, 'quantity', requested.quantity, 'discount', requested.discount) order by requested.product_id)
      from (
        select product_id, sum(quantity)::integer as quantity,
          sum(coalesce(discount, 0))::numeric(14,2) as discount
        from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
        group by product_id
      ) requested
    ), '[]'::jsonb),
    'payment_method', p_payment_method,
    'paid_amount', p_paid_amount,
    'notes', nullif(btrim(p_notes), '')
  )::text) into request_fingerprint;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_idempotency_key::text, 0));

  if not exists (select 1 from public.warehouses warehouse where warehouse.id = p_warehouse_id and warehouse.branch_id = p_branch_id and warehouse.active) then
    raise exception 'warehouse does not belong to active branch' using errcode = '22023';
  end if;
  if not exists (select 1 from public.branches branch where branch.id = p_branch_id and branch.active) then
    raise exception 'active branch required' using errcode = '22023';
  end if;
  if not private.has_role(array['owner','admin']::public.app_role[]) and not exists (
    select 1 from public.profiles profile
    where profile.id = actor_id and (profile.assigned_warehouse_id = p_warehouse_id or profile.branch_id = p_branch_id)
  ) then
    raise exception 'branch or warehouse access denied' using errcode = '42501';
  end if;
  if p_customer_account_id is not null and not exists (select 1 from public.business_accounts where id = p_customer_account_id) then
    raise exception 'customer account not found' using errcode = '23503';
  end if;

  select invoice.id, invoice.invoice_number, invoice.created_by, invoice.idempotency_fingerprint
  into existing_invoice_id, invoice_number, existing_created_by, existing_fingerprint
  from public.sales_invoices invoice where invoice.client_idempotency_key = p_idempotency_key;
  if existing_invoice_id is not null then
    if existing_created_by is distinct from actor_id or existing_fingerprint is distinct from request_fingerprint then
      raise exception 'idempotency key reused with a different sale' using errcode = '22023';
    end if;
    invoice_id := existing_invoice_id;
    return next;
    return;
  end if;

  with requested as (
    select product_id, sum(quantity)::integer as quantity, sum(coalesce(discount, 0))::numeric(14,2) as discount
    from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
    group by product_id
  ) select count(*) into requested_count from requested;

  perform 1
  from public.inventory_balances balance
  join (
    select product_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
    group by product_id
  ) requested on requested.product_id = balance.product_id
  where balance.warehouse_id = p_warehouse_id
  order by balance.product_id
  for update of balance;

  with requested as (
    select product_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
    group by product_id
  )
  select count(*) into available_count
  from requested
  join public.products product on product.id = requested.product_id and product.active and product.public_price is not null
  join public.inventory_balances balance on balance.product_id = requested.product_id and balance.warehouse_id = p_warehouse_id and balance.quantity >= requested.quantity;
  if available_count <> requested_count then
    raise exception 'one or more products are unavailable or stock is insufficient' using errcode = '22023';
  end if;

  for item in
    with requested as (
      select product_id, sum(quantity)::integer as quantity, sum(coalesce(discount, 0))::numeric(14,2) as discount
      from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
      group by product_id
    )
    select product.id, product.sku, product.name, product.public_price, requested.quantity, requested.discount
    from requested join public.products product on product.id = requested.product_id
    order by product.id
  loop
    if item.discount > item.public_price * item.quantity then
      raise exception 'discount exceeds line total' using errcode = '22023';
    end if;
    subtotal_value := subtotal_value + (item.public_price * item.quantity);
    discount_value := discount_value + item.discount;
  end loop;
  total_value := subtotal_value - discount_value;
  if p_paid_amount > total_value then
    raise exception 'paid amount exceeds sale total' using errcode = '22023';
  end if;
  balance_value := total_value - p_paid_amount;
  payment_state := case when balance_value = 0 then 'paid' when p_paid_amount = 0 then 'unpaid' else 'partial' end;

  insert into public.sales_invoices(branch_id, warehouse_id, customer_account_id, created_by, payment_status, subtotal, discount_total, total, paid_total, balance_due, notes, client_idempotency_key, idempotency_fingerprint)
  values (p_branch_id, p_warehouse_id, p_customer_account_id, actor_id, payment_state, subtotal_value, discount_value, total_value, p_paid_amount, balance_value, nullif(trim(p_notes), ''), p_idempotency_key, request_fingerprint)
  returning id, sales_invoices.invoice_number into invoice_id, invoice_number;

  for item in
    with requested as (
      select product_id, sum(quantity)::integer as quantity, sum(coalesce(discount, 0))::numeric(14,2) as discount
      from jsonb_to_recordset(p_items) as input(product_id uuid, quantity integer, discount numeric)
      group by product_id
    )
    select product.id, product.sku, product.name, product.public_price, requested.quantity, requested.discount
    from requested join public.products product on product.id = requested.product_id
    order by product.id
  loop
    insert into public.sales_invoice_items(invoice_id, product_id, sku_snapshot, name_snapshot, quantity, unit_price, discount, line_total)
    values (invoice_id, item.id, item.sku, item.name, item.quantity, item.public_price, item.discount, (item.public_price * item.quantity) - item.discount);
    update public.inventory_balances set quantity = quantity - item.quantity, updated_at = now()
    where warehouse_id = p_warehouse_id and product_id = item.id;
    insert into public.inventory_movements(warehouse_id, product_id, quantity_delta, reason, reference_type, reference_id, created_by)
    values (p_warehouse_id, item.id, -item.quantity, 'pos_sale', 'sales_invoice', invoice_id, actor_id);
  end loop;
  if p_paid_amount > 0 then
    insert into public.sales_invoice_payments(invoice_id, amount, method, received_by)
    values (invoice_id, p_paid_amount, p_payment_method, actor_id);
  end if;
  insert into public.audit_log(actor_id, action, entity_type, entity_id, details)
  values (actor_id, 'create_pos_sale', 'sales_invoice', invoice_id, jsonb_build_object('invoice_number', invoice_number, 'warehouse_id', p_warehouse_id, 'total', total_value));
  return next;
end;
$$;

revoke all on function public.create_pos_sale(uuid, uuid, uuid, jsonb, text, numeric, uuid, text) from public, anon;
grant execute on function public.create_pos_sale(uuid, uuid, uuid, jsonb, text, numeric, uuid, text) to authenticated;
