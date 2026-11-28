-- DREAM wholesale ERP foundation. Apply with Supabase CLI after reviewing SECURITY.md.
create extension if not exists pgcrypto;

create type public.business_status as enum ('new','under_review','approved','rejected','suspended');
create type public.order_status as enum ('new','pending_review','confirmed','preparing','ready','shipped','completed','cancelled','rejected');
create type public.payment_status as enum ('pending','under_review','approved','rejected','refunded');
create type public.app_role as enum ('owner','admin','sales','warehouse','finance','support','customer');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.customer_tiers (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  description text, active boolean not null default true, created_at timestamptz not null default now()
);
create table public.business_accounts (
  id uuid primary key default gen_random_uuid(), profile_id uuid not null unique references public.profiles(id),
  business_name text not null, business_type text not null, tax_number text,
  address text, city text, status public.business_status not null default 'new',
  tier_id uuid references public.customer_tiers(id), reviewed_by uuid references public.profiles(id), reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((status = 'approved' and tier_id is not null) or status <> 'approved')
);
create table public.categories (
  id uuid primary key default gen_random_uuid(), name text not null, name_en text,
  slug text not null unique, parent_id uuid references public.categories(id), active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(), sku text not null unique, barcode text unique,
  name text not null, name_en text, description text, brand text, category_id uuid references public.categories(id),
  active boolean not null default false, min_order_qty integer not null default 1 check(min_order_qty > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null, alt_text text, sort_order integer not null default 0
);
create table public.price_lists (
  id uuid primary key default gen_random_uuid(), name text not null,
  tier_id uuid references public.customer_tiers(id), business_account_id uuid references public.business_accounts(id),
  active boolean not null default true, created_at timestamptz not null default now(),
  check (tier_id is not null or business_account_id is not null)
);
create table public.product_prices (
  id uuid primary key default gen_random_uuid(), price_list_id uuid not null references public.price_lists(id),
  product_id uuid not null references public.products(id), unit_price numeric(12,2) not null check(unit_price >= 0),
  min_qty integer not null default 1 check(min_qty > 0), valid_from timestamptz not null default now(), valid_until timestamptz,
  active boolean not null default true, created_at timestamptz not null default now(),
  check (valid_until is null or valid_until > valid_from)
);
create index product_prices_lookup on public.product_prices(price_list_id,product_id,active,valid_from,valid_until);
create table public.branches (
  id uuid primary key default gen_random_uuid(), name text not null, address text, active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.warehouses (
  id uuid primary key default gen_random_uuid(), branch_id uuid references public.branches(id), name text not null,
  active boolean not null default true, created_at timestamptz not null default now()
);
create table public.inventory_balances (
  warehouse_id uuid not null references public.warehouses(id), product_id uuid not null references public.products(id),
  quantity integer not null default 0 check(quantity >= 0), updated_at timestamptz not null default now(),
  primary key(warehouse_id,product_id)
);
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(), warehouse_id uuid not null references public.warehouses(id),
  product_id uuid not null references public.products(id), quantity_delta integer not null check(quantity_delta <> 0),
  reason text not null, reference_type text, reference_id uuid, created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.orders (
  id uuid primary key default gen_random_uuid(), order_number bigint generated always as identity unique,
  business_account_id uuid not null references public.business_accounts(id), status public.order_status not null default 'new',
  currency char(3) not null default 'EGP', subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check(discount_total >= 0), shipping_total numeric(14,2) not null default 0 check(shipping_total >= 0),
  total numeric(14,2) not null default 0 check(total >= 0), notes text, internal_notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  product_id uuid not null references public.products(id), sku_snapshot text not null, name_snapshot text not null,
  quantity integer not null check(quantity > 0), unit_price numeric(12,2) not null check(unit_price >= 0),
  discount numeric(12,2) not null default 0 check(discount >= 0), line_total numeric(14,2) not null check(line_total >= 0)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
  amount numeric(14,2) not null check(amount > 0), method text not null,
  status public.payment_status not null default 'pending', receipt_path text,
  reviewed_by uuid references public.profiles(id), reviewed_at timestamptz,
  idempotency_key uuid not null unique default gen_random_uuid(), created_at timestamptz not null default now()
);
create table public.audit_log (
  id bigint generated always as identity primary key, actor_id uuid references public.profiles(id),
  action text not null, entity_type text not null, entity_id uuid, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Explicit least-privilege Data API grants. RLS below remains the row-level boundary.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.categories, public.products, public.product_images to anon;
grant select on public.profiles, public.customer_tiers, public.business_accounts,
  public.categories, public.products, public.product_images, public.price_lists,
  public.product_prices, public.inventory_balances, public.inventory_movements,
  public.orders, public.order_items, public.payments, public.audit_log to authenticated;
grant update on public.profiles to authenticated;
grant insert, update on public.business_accounts to authenticated;
grant select, insert, update, delete on public.customer_tiers, public.categories,
  public.products, public.price_lists, public.product_prices to authenticated;
grant update on public.orders, public.payments to authenticated;
grant insert on public.audit_log to authenticated;
grant usage on sequence public.audit_log_id_seq to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.has_role(allowed public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = any(allowed))
$$;
create or replace function private.is_approved_customer()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.business_accounts b where b.profile_id = (select auth.uid()) and b.status = 'approved')
$$;
revoke all on function private.has_role(public.app_role[]) from public, anon;
revoke all on function private.is_approved_customer() from public, anon;
grant execute on function private.has_role(public.app_role[]) to authenticated;
grant execute on function private.is_approved_customer() to authenticated;

alter table public.profiles enable row level security;
alter table public.customer_tiers enable row level security;
alter table public.business_accounts enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.price_lists enable row level security;
alter table public.product_prices enable row level security;
alter table public.branches enable row level security;
alter table public.warehouses enable row level security;
alter table public.inventory_balances enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.audit_log enable row level security;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name, role)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)), 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create policy "profiles self or staff read" on public.profiles for select to authenticated using (id=(select auth.uid()) or private.has_role(array['owner','admin']::public.app_role[]));
create policy "profiles self update limited" on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()) and role='customer');
create policy "tiers approved read" on public.customer_tiers for select to authenticated using (active and private.is_approved_customer() or private.has_role(array['owner','admin']::public.app_role[]));
create policy "business self read" on public.business_accounts for select to authenticated using (profile_id=(select auth.uid()) or private.has_role(array['owner','admin','sales']::public.app_role[]));
create policy "business self registration" on public.business_accounts for insert to authenticated with check (profile_id=(select auth.uid()) and status='new' and tier_id is null);
create policy "business staff manage" on public.business_accounts for update to authenticated using (private.has_role(array['owner','admin','sales']::public.app_role[])) with check (private.has_role(array['owner','admin','sales']::public.app_role[]));
create policy "active catalog read" on public.categories for select to anon,authenticated using (active);
create policy "active products read" on public.products for select to anon,authenticated using (active);
create policy "product images read" on public.product_images for select to anon,authenticated using (exists(select 1 from public.products p where p.id=product_id and p.active));
create policy "staff catalog write" on public.categories for all to authenticated using (private.has_role(array['owner','admin']::public.app_role[])) with check (private.has_role(array['owner','admin']::public.app_role[]));
create policy "staff products write" on public.products for all to authenticated using (private.has_role(array['owner','admin','warehouse']::public.app_role[])) with check (private.has_role(array['owner','admin','warehouse']::public.app_role[]));
create policy "price read approved" on public.product_prices for select to authenticated using (active and private.is_approved_customer() and exists(select 1 from public.price_lists l join public.business_accounts b on b.tier_id=l.tier_id or b.id=l.business_account_id where b.profile_id=(select auth.uid()) and l.active and l.id=price_list_id));
create policy "staff prices manage" on public.product_prices for all to authenticated using (private.has_role(array['owner','admin','finance']::public.app_role[])) with check (private.has_role(array['owner','admin','finance']::public.app_role[]));
create policy "staff price lists manage" on public.price_lists for all to authenticated using (private.has_role(array['owner','admin','finance']::public.app_role[])) with check (private.has_role(array['owner','admin','finance']::public.app_role[]));
create policy "staff tiers manage" on public.customer_tiers for all to authenticated using (private.has_role(array['owner','admin']::public.app_role[])) with check (private.has_role(array['owner','admin']::public.app_role[]));
create policy "staff inventory read" on public.inventory_balances for select to authenticated using (private.has_role(array['owner','admin','warehouse','sales']::public.app_role[]));
create policy "staff inventory movement read" on public.inventory_movements for select to authenticated using (private.has_role(array['owner','admin','warehouse']::public.app_role[]));
create policy "orders owner or staff read" on public.orders for select to authenticated using (exists(select 1 from public.business_accounts b where b.id=business_account_id and b.profile_id=(select auth.uid())) or private.has_role(array['owner','admin','sales','finance','warehouse']::public.app_role[]));
create policy "staff order update" on public.orders for update to authenticated using (private.has_role(array['owner','admin','sales','warehouse']::public.app_role[])) with check (private.has_role(array['owner','admin','sales','warehouse']::public.app_role[]));
create policy "items owner or staff read" on public.order_items for select to authenticated using (exists(select 1 from public.orders o join public.business_accounts b on b.id=o.business_account_id where o.id=order_id and b.profile_id=(select auth.uid())) or private.has_role(array['owner','admin','sales','finance','warehouse']::public.app_role[]));
create policy "payment owner or staff read" on public.payments for select to authenticated using (exists(select 1 from public.orders o join public.business_accounts b on b.id=o.business_account_id where o.id=order_id and b.profile_id=(select auth.uid())) or private.has_role(array['owner','admin','finance']::public.app_role[]));
create policy "finance payment update" on public.payments for update to authenticated using (private.has_role(array['owner','admin','finance']::public.app_role[])) with check (private.has_role(array['owner','admin','finance']::public.app_role[]));
create policy "audit staff read" on public.audit_log for select to authenticated using (private.has_role(array['owner','admin']::public.app_role[]));
create policy "audit append" on public.audit_log for insert to authenticated with check (actor_id=(select auth.uid()));

-- Order item, order and payment creation deliberately have no client INSERT policy.
-- Add a transactional SECURITY DEFINER RPC before enabling checkout. It must derive prices
-- from the signed-in customer's approved tier, recheck inventory and minimum quantities,
-- snapshot product and price values, reserve stock, and use an idempotency key.
-- The public browser key must never receive service_role privileges.
