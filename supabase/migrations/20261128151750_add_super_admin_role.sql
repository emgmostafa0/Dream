-- Keep the existing owner/admin roles intact and add a distinct platform owner role.
alter type public.app_role add value if not exists 'super_admin';
