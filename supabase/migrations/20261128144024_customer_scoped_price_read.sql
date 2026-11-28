-- Let approved business accounts read only their own account or tier price lists.
-- Staff access remains governed by the existing price management roles.
drop policy if exists "approved customer reads own price lists" on public.price_lists;
create policy "approved customer reads own price lists"
on public.price_lists for select to authenticated
using (
  active
  and (
    (select private.has_role(array['owner','admin','finance']::public.app_role[]))
    or (
      (select private.is_approved_customer())
      and exists (
        select 1
        from public.business_accounts account
        where account.profile_id = (select auth.uid())
          and account.status = 'approved'
          and (
            price_lists.business_account_id = account.id
            or (price_lists.tier_id is not null and price_lists.tier_id = account.tier_id)
          )
      )
    )
  )
);

drop policy if exists "approved customer reads scoped product prices" on public.product_prices;
create policy "approved customer reads scoped product prices"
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
        or (
          (select private.is_approved_customer())
          and exists (
            select 1
            from public.business_accounts account
            where account.profile_id = (select auth.uid())
              and account.status = 'approved'
              and (
                price_list.business_account_id = account.id
                or (price_list.tier_id is not null and price_list.tier_id = account.tier_id)
              )
          )
        )
      )
  )
);
