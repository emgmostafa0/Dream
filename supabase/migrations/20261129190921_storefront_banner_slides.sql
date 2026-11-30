create table public.storefront_banner_images (
  id uuid primary key default gen_random_uuid(),
  banner_id uuid not null references public.storefront_banners(id) on delete cascade,
  storage_path text not null check (storage_path ~ '^banners/[0-9a-f-]{36}\.(jpg|png|webp|avif)$'),
  mobile_storage_path text check (mobile_storage_path is null or mobile_storage_path ~ '^banners/[0-9a-f-]{36}\.(jpg|png|webp|avif)$'),
  title text check (title is null or length(title) <= 160),
  description text check (description is null or length(description) <= 300),
  href text check (href is null or (href like '/%' and href not like '//%' and length(href) <= 300)),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index storefront_banner_images_live_order on public.storefront_banner_images (banner_id, active, sort_order);
alter table public.storefront_banner_images enable row level security;
revoke all on public.storefront_banner_images from public, anon, authenticated;
grant select on public.storefront_banner_images to anon, authenticated;
grant insert, update, delete on public.storefront_banner_images to authenticated;

create policy "live storefront banner images read"
on public.storefront_banner_images for select to anon, authenticated
using (
  active and exists (
    select 1 from public.storefront_banners as banner
    where banner.id = banner_id
      and banner.active
      and (banner.starts_at is null or banner.starts_at <= now())
      and (banner.ends_at is null or banner.ends_at > now())
  )
);

create policy "staff storefront banner images manage"
on public.storefront_banner_images for all to authenticated
using ((select private.has_role(array['owner','admin']::public.app_role[])))
with check ((select private.has_role(array['owner','admin']::public.app_role[])));

insert into public.storefront_banner_images (banner_id, storage_path, title, description, href, active, sort_order)
select id, storage_path, title, subtitle, href, true, sort_order
from public.storefront_banners;

comment on table public.storefront_banner_images is 'Individual responsive slides belonging to a storefront banner campaign.';
