-- One verified mailbox may bootstrap the platform super administrator. The address
-- is checked in auth.users, and client-supplied user metadata is never used as authority.
create or replace function private.has_role(allowed public.app_role[])
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and (profile.role = 'super_admin'::public.app_role or profile.role = any(allowed))
  )
$$;

create or replace function private.guard_super_admin_profile()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'super_admin'::public.app_role then
      raise exception 'the primary super administrator profile cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;

  if old.role = 'super_admin'::public.app_role
     and (new.role <> old.role or new.id <> old.id) then
    raise exception 'the primary super administrator role and identity are immutable' using errcode = '42501';
  end if;

  if new.role = 'super_admin'::public.app_role and not exists (
    select 1 from auth.users as auth_user
    where auth_user.id = new.id
      and lower(auth_user.email) = 'eng.mostafaayman001@gmail.com'
      and auth_user.email_confirmed_at is not null
      and auth_user.deleted_at is null
      and (auth_user.banned_until is null or auth_user.banned_until <= now())
  ) then
    raise exception 'super administrator is reserved for the verified primary account' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_super_admin_profile() from public, anon, authenticated;

drop trigger if exists guard_super_admin_profile on public.profiles;
create trigger guard_super_admin_profile
before update or delete on public.profiles
for each row execute function private.guard_super_admin_profile();

create or replace function private.protect_primary_super_admin_auth_user()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.profiles as profile
    where profile.id = old.id and profile.role = 'super_admin'::public.app_role
  ) then
    if tg_op = 'DELETE' then
      raise exception 'the primary super administrator account cannot be deleted' using errcode = '42501';
    end if;
    if lower(coalesce(new.email, '')) <> 'eng.mostafaayman001@gmail.com'
       or new.email_confirmed_at is null
       or new.deleted_at is not null
       or (new.banned_until is not null and new.banned_until > now()) then
      raise exception 'the primary super administrator account cannot be disabled or reassigned' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.protect_primary_super_admin_auth_user() from public, anon, authenticated;

drop trigger if exists protect_primary_super_admin_auth_user on auth.users;
create trigger protect_primary_super_admin_auth_user
before update of email, email_confirmed_at, banned_until, deleted_at or delete on auth.users
for each row execute function private.protect_primary_super_admin_auth_user();

create or replace function private.provision_verified_primary_super_admin()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed_profile_id uuid;
begin
  if lower(coalesce(new.email, '')) <> 'eng.mostafaayman001@gmail.com'
     or new.email_confirmed_at is null
     or new.deleted_at is not null
     or (new.banned_until is not null and new.banned_until > now()) then
    return new;
  end if;

  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    'super_admin'::public.app_role
  )
  on conflict (id) do update set role = 'super_admin'::public.app_role
  where public.profiles.role <> 'super_admin'::public.app_role
  returning id into changed_profile_id;

  if changed_profile_id is not null then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
    values (null, 'bootstrap_super_admin', 'profile', changed_profile_id,
      jsonb_build_object('email', lower(new.email), 'source', 'verified_primary_auth_identity'));
  end if;
  return new;
end;
$$;
revoke all on function private.provision_verified_primary_super_admin() from public, anon, authenticated;

drop trigger if exists provision_verified_primary_super_admin on auth.users;
create trigger provision_verified_primary_super_admin
after insert or update of email, email_confirmed_at on auth.users
for each row execute function private.provision_verified_primary_super_admin();

-- Role is not an editable profile attribute. Grant only the self-service fields.
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
drop policy if exists "profiles self update limited" on public.profiles;
create policy "profiles self update limited"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- These tables had RLS enabled but no access policies in the foundation migration.
grant select, insert, update, delete on public.branches, public.warehouses to authenticated;
drop policy if exists "staff branch management" on public.branches;
create policy "staff branch management" on public.branches for all to authenticated
using (private.has_role(array['owner','admin']::public.app_role[]))
with check (private.has_role(array['owner','admin']::public.app_role[]));
drop policy if exists "staff warehouse management" on public.warehouses;
create policy "staff warehouse management" on public.warehouses for all to authenticated
using (private.has_role(array['owner','admin','warehouse']::public.app_role[]))
with check (private.has_role(array['owner','admin','warehouse']::public.app_role[]));

-- Provision the already confirmed account once, idempotently. No password is created.
do $$
declare
  primary_user auth.users%rowtype;
  changed_profile_id uuid;
begin
  select * into primary_user
  from auth.users
  where lower(email) = 'eng.mostafaayman001@gmail.com'
    and email_confirmed_at is not null
    and deleted_at is null
    and (banned_until is null or banned_until <= now());

  if primary_user.id is null then
    raise notice 'Primary super administrator account is missing or unverified; verified signup will provision it later.';
    return;
  end if;

  insert into public.profiles (id, full_name, role)
  values (
    primary_user.id,
    coalesce(nullif(primary_user.raw_user_meta_data ->> 'full_name', ''), split_part(primary_user.email, '@', 1)),
    'super_admin'::public.app_role
  )
  on conflict (id) do update set role = 'super_admin'::public.app_role
  where public.profiles.role <> 'super_admin'::public.app_role
  returning id into changed_profile_id;

  if changed_profile_id is not null then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
    values (null, 'bootstrap_super_admin', 'profile', changed_profile_id,
      jsonb_build_object('email', lower(primary_user.email), 'source', 'verified_primary_auth_identity'));
  end if;
end;
$$;
