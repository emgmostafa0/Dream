'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(24).regex(/^(?:|[+0-9][0-9+() -]{6,23})$/),
});

const businessProfileSchema = z.object({
  business_name: z.string().trim().min(2).max(160),
  business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']),
  tax_number: z.string().trim().max(60),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(100),
});

export async function updateOwnProfile(formData: FormData) {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/account/profile?error=validation');
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/account/profile?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/profile');
  const { data: updatedProfile, error } = await supabase.from('profiles')
    .update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null })
    .eq('id', user.id)
    .select('id')
    .maybeSingle();
  if (error || !updatedProfile) redirect('/account/profile?error=save');
  revalidatePath('/account'); revalidatePath('/account/profile');
  redirect('/account/profile?saved=1');
}

export async function updateOwnBusinessProfile(formData: FormData) {
  const parsed = businessProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/account/profile?error=business-validation');
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/account/profile?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/profile');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('phone')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) redirect('/account/profile?error=business-save');
  if (!profile?.phone || !/^[+0-9][0-9+() -]{6,23}$/.test(profile.phone.trim())) {
    redirect('/account/profile?error=phone-required');
  }

  const { error } = await supabase.rpc('update_own_business_checkout_profile', {
    p_business_name: parsed.data.business_name,
    p_business_type: parsed.data.business_type,
    p_tax_number: parsed.data.tax_number || null,
    p_address: parsed.data.address,
    p_city: parsed.data.city,
    p_phone: profile.phone,
  });
  if (error) redirect('/account/profile?error=business-save');
  revalidatePath('/account');
  revalidatePath('/account/profile');
  revalidatePath('/checkout/payment');
  redirect('/account/profile?businessSaved=1');
}
