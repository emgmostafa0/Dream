'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function manager() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin', 'owner', 'admin'].includes(profile.role)) return null;
  return { supabase, user };
}

function clean(input: { title: string; subtitle: string; href: string; path?: string; startsAt?: string; endsAt?: string }) {
  const title = input.title.trim(); const subtitle = input.subtitle.trim(); const href = input.href.trim();
  if (!title || title.length > 160 || subtitle.length > 300 || !href.startsWith('/') || href.startsWith('//') || href.length > 300) return null;
  if (input.path && !/^banners\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(input.path)) return null;
  const startDate = input.startsAt ? new Date(input.startsAt) : null;
  const endDate = input.endsAt ? new Date(input.endsAt) : null;
  if (startDate && !Number.isFinite(startDate.getTime()) || endDate && !Number.isFinite(endDate.getTime()) || startDate && endDate && endDate <= startDate) return null;
  const starts_at = startDate?.toISOString() ?? null;
  const ends_at = endDate?.toISOString() ?? null;
  return { title, subtitle: subtitle || null, href, starts_at, ends_at };
}

export async function createBanner(input: { title: string; subtitle: string; href: string; path: string; startsAt?: string; endsAt?: string }) {
  const auth = await manager(); const values = clean(input);
  if (!auth || !values || !input.path) return { ok: false, message: 'تعذر الحفظ: تحقق من الصلاحيات والبيانات.' };
  const { supabase, user } = auth;
  const { error } = await supabase.from('storefront_banners').insert({ ...values, storage_path: input.path, created_by: user.id });
  if (error) return { ok: false, message: 'تعذر ربط العرض بقاعدة البيانات.' };
  revalidatePath('/'); revalidatePath('/admin/storefront');
  return { ok: true, message: 'تم نشر البنر.' };
}

export async function updateBanner(id: string, input: { title: string; subtitle: string; href: string; path?: string; startsAt?: string; endsAt?: string }) {
  const auth = await manager(); const values = clean(input);
  if (!auth || !values || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر حفظ التعديل.' };
  const { supabase } = auth;
  const { data: previous } = await supabase.from('storefront_banners').select('storage_path').eq('id', id).maybeSingle();
  if (!previous) return { ok: false, message: 'العرض غير موجود.' };
  const { error } = await supabase.from('storefront_banners').update({ ...values, ...(input.path ? { storage_path: input.path } : {}), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر تحديث العرض.' };
  if (input.path && input.path !== previous.storage_path) await supabase.storage.from('dream-storefront').remove([previous.storage_path]);
  revalidatePath('/'); revalidatePath('/admin/storefront');
  return { ok: true, message: 'تم تحديث العرض.' };
}

export async function toggleBanner(id: string, active: boolean) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر تغيير الحالة.' };
  const { error } = await auth.supabase.from('storefront_banners').update({ active, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر تغيير الحالة.' };
  revalidatePath('/'); revalidatePath('/admin/storefront');
  return { ok: true, message: active ? 'تم تفعيل العرض.' : 'تم إيقاف العرض.' };
}

export async function deleteBanner(id: string) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر حذف العرض.' };
  const { supabase } = auth;
  const { data: row } = await supabase.from('storefront_banners').select('storage_path').eq('id', id).maybeSingle();
  if (!row) return { ok: false, message: 'العرض غير موجود.' };
  const { error } = await supabase.from('storefront_banners').delete().eq('id', id);
  if (error) return { ok: false, message: 'تعذر حذف العرض.' };
  const { count } = await supabase.from('storefront_banners').select('id', { count: 'exact', head: true }).eq('storage_path', row.storage_path);
  if (count === 0 && row.storage_path.startsWith('banners/')) await supabase.storage.from('dream-storefront').remove([row.storage_path]);
  revalidatePath('/'); revalidatePath('/admin/storefront');
  return { ok: true, message: 'تم حذف العرض.' };
}
