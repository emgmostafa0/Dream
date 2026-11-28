create table public.storefront_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  subtitle text check (subtitle is null or length(subtitle) <= 300),
  href text not null check (href like '/%' and href not like '//%' and length(href) <= 300),
  storage_path text not null,
  active boolean not null default false,
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index storefront_banners_live_order on public.storefront_banners (active, sort_order, starts_at, ends_at);
alter table public.storefront_banners enable row level security;
grant select on public.storefront_banners to anon, authenticated;
grant insert, update, delete on public.storefront_banners to authenticated;
create policy "live storefront banners read" on public.storefront_banners for select to anon, authenticated
using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy "staff storefront banners manage" on public.storefront_banners for all to authenticated
using (private.has_role(array['owner','admin']::public.app_role[]))
with check (private.has_role(array['owner','admin']::public.app_role[]));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dream-storefront', 'dream-storefront', true, 10485760, array['image/jpeg','image/png','image/webp','image/avif']::text[])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy "storefront media staff insert" on storage.objects for insert to authenticated
with check (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] = 'banners' and (select private.has_role(array['owner','admin']::public.app_role[])));
create policy "storefront media staff update" on storage.objects for update to authenticated
using (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] = 'banners' and (select private.has_role(array['owner','admin']::public.app_role[])))
with check (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] = 'banners' and (select private.has_role(array['owner','admin']::public.app_role[])));
create policy "storefront media staff delete" on storage.objects for delete to authenticated
using (bucket_id = 'dream-storefront' and (storage.foldername(name))[1] = 'banners' and (select private.has_role(array['owner','admin']::public.app_role[])));
