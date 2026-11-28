insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']::text[])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "product image staff insert" on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'products' and (select private.has_role(array['owner','admin','warehouse']::public.app_role[])));
create policy "product image staff update" on storage.objects for update to authenticated
using (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'products' and (select private.has_role(array['owner','admin','warehouse']::public.app_role[])))
with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'products' and (select private.has_role(array['owner','admin','warehouse']::public.app_role[])));
create policy "product image staff delete" on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'products' and (select private.has_role(array['owner','admin','warehouse']::public.app_role[])));

grant insert, update, delete on public.product_images to authenticated;
create policy "staff product images manage" on public.product_images for all to authenticated
using (private.has_role(array['owner','admin','warehouse']::public.app_role[]))
with check (private.has_role(array['owner','admin','warehouse']::public.app_role[]));
