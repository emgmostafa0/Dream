'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const profileSchema = z.object({ full_name: z.string().trim().min(2).max(120), phone: z.string().trim().max(24) });

export async function updateOwnProfile(formData: FormData) {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/account/profile?error=validation');
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/account/profile?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/account/profile');
  const { error } = await supabase.from('profiles').update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null }).eq('id', user.id);
  if (error) redirect('/account/profile?error=save');
  revalidatePath('/account'); revalidatePath('/account/profile');
  redirect('/account/profile?saved=1');
}
