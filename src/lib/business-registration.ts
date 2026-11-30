import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';

const businessMetadataSchema = z.object({
  business_name: z.string().trim().min(2).max(160).optional(),
  business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']).optional(),
  city: z.string().trim().max(100).optional(),
});

export async function ensureBusinessAccount(supabase: SupabaseClient, user: User) {
  const { data: existing, error: lookupError } = await supabase
    .from('business_accounts')
    .select('id')
    .eq('profile_id', user.id)
    .maybeSingle();
  if (lookupError) return { ok: false as const, reason: 'business account lookup failed' };
  if (existing) return { ok: true as const };

  const metadata = businessMetadataSchema.safeParse(user.user_metadata);
  const { error: insertError } = await supabase.from('business_accounts').insert({
    profile_id: user.id,
    business_name: metadata.success ? metadata.data.business_name ?? '' : '',
    business_type: metadata.success ? metadata.data.business_type ?? '' : '',
    city: metadata.success ? metadata.data.city || null : null,
    status: 'new',
    tier_id: null,
  });
  if (!insertError) return { ok: true as const };

  if (insertError.code === '23505') {
    const { data: racedAccount, error: raceLookupError } = await supabase
      .from('business_accounts')
      .select('id')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (!raceLookupError && racedAccount) return { ok: true as const };
  }
  return { ok: false as const, reason: 'business account could not be created' };
}
