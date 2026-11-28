import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';

const metadataSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  business_name: z.string().trim().min(2).max(160),
  business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']),
  phone: z.string().trim().min(7).max(24),
  city: z.string().trim().max(100).optional().default(''),
});

export async function saveBusinessRegistration(supabase: SupabaseClient, user: User) {
  const parsed = metadataSchema.safeParse(user.user_metadata);
  if (!parsed.success) return { ok: false as const, reason: 'registration metadata is incomplete' };

  const { data: existing, error: lookupError } = await supabase
    .from('business_accounts')
    .select('id')
    .eq('profile_id', user.id)
    .maybeSingle();
  if (lookupError) return { ok: false as const, reason: 'business account lookup failed' };
  if (existing) return { ok: true as const };

  const { error: insertError } = await supabase.from('business_accounts').insert({
    profile_id: user.id,
    business_name: parsed.data.business_name,
    business_type: parsed.data.business_type,
    phone: parsed.data.phone,
    city: parsed.data.city,
    status: 'new',
    tier_id: null,
  });
  if (insertError) return { ok: false as const, reason: 'business account insert failed' };
  return { ok: true as const };
}
