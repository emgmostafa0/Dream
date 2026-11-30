'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';

type SlideInput = { path: string; mobilePath?: string; title?: string; description?: string; href?: string };
type CampaignInput = { title: string; subtitle: string; startsAt?: string; endsAt?: string; active?: boolean };

async function manager() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin', 'owner', 'admin'].includes(profile.role)) return null;
  return { supabase, user };
}

function validPath(path: string) {
  return /^banners\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(path);
}

function cleanCampaign(input: CampaignInput) {
  if (!input || typeof input.title !== 'string' || typeof input.subtitle !== 'string') return null;
  if (input.startsAt != null && typeof input.startsAt !== 'string' || input.endsAt != null && typeof input.endsAt !== 'string') return null;
  const title = input.title.trim();
  const subtitle = input.subtitle.trim();
  const startDate = input.startsAt ? new Date(input.startsAt) : null;
  const endDate = input.endsAt ? new Date(input.endsAt) : null;
  if (!title || title.length > 160 || subtitle.length > 300) return null;
  if ((startDate && !Number.isFinite(startDate.getTime())) || (endDate && !Number.isFinite(endDate.getTime())) || (startDate && endDate && endDate <= startDate)) return null;
  return { title, subtitle: subtitle || null, starts_at: startDate?.toISOString() ?? null, ends_at: endDate?.toISOString() ?? null };
}

function cleanSlides(slides: SlideInput[]) {
  if (!Array.isArray(slides) || !slides.length || slides.length > 20) return null;
  const normalized = slides.map((slide, index) => {
    if (!slide || typeof slide.path !== 'string' || slide.mobilePath != null && typeof slide.mobilePath !== 'string') return null;
    if (slide.title != null && typeof slide.title !== 'string' || slide.description != null && typeof slide.description !== 'string' || slide.href != null && typeof slide.href !== 'string') return null;
    const title = slide.title?.trim() || null;
    const description = slide.description?.trim() || null;
    const href = slide.href?.trim() || null;
    if (!validPath(slide.path) || (slide.mobilePath && !validPath(slide.mobilePath))) return null;
    if ((title && title.length > 160) || (description && description.length > 300)) return null;
    if (href && (!href.startsWith('/') || href.startsWith('//') || href.length > 300)) return null;
    return { storage_path: slide.path, mobile_storage_path: slide.mobilePath || null, title, description, href, active: true, sort_order: index };
  });
  if (normalized.some((slide) => slide === null)) return null;
  return normalized.filter((slide): slide is NonNullable<typeof slide> => slide !== null);
}

function refresh() {
  revalidatePath('/');
  revalidatePath('/admin/storefront');
}

export async function createBanner(input: CampaignInput & { slides: SlideInput[] }) {
  if (!input || !Array.isArray(input.slides) || input.active != null && typeof input.active !== 'boolean') return { ok: false, message: 'بيانات الحملة غير صالحة.' };
  const auth = await manager();
  const values = cleanCampaign(input);
  const slides = cleanSlides(input.slides);
  if (!auth || !values || !slides) return { ok: false, message: 'تعذر الحفظ. تحقق من الصلاحيات وبيانات الحملة والصور.' };
  const { supabase, user } = auth;
  const { data: campaign, error } = await supabase.from('storefront_banners').insert({ ...values, href: '/', storage_path: slides[0].storage_path, active: input.active ?? true, created_by: user.id }).select('id').single();
  if (error || !campaign) return { ok: false, message: 'تعذر إنشاء الحملة في قاعدة البيانات.' };
  const { error: imageError } = await supabase.from('storefront_banner_images').insert(slides.map((slide) => ({ ...slide, banner_id: campaign.id })));
  if (imageError) {
    const { error: rollbackError } = await supabase.from('storefront_banners').delete().eq('id', campaign.id);
    return { ok: false, message: rollbackError ? 'تعذر ربط الصور وفشل تنظيف سجل الحملة؛ راجع الحملة قبل إعادة المحاولة.' : 'تعذر ربط الصور بالحملة، وأُلغي سجل الحملة.' };
  }
  refresh();
  return { ok: true, message: 'تم حفظ الحملة وصورها.' };
}

export async function updateBanner(id: string, input: CampaignInput) {
  const auth = await manager();
  const values = cleanCampaign(input);
  if (!auth || !values || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر حفظ التعديل.' };
  const { error } = await auth.supabase.from('storefront_banners').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر تحديث الحملة.' };
  refresh();
  return { ok: true, message: 'تم تحديث الحملة.' };
}

export async function addBannerImages(id: string, input: SlideInput[]) {
  const auth = await manager();
  const slides = cleanSlides(input);
  if (!auth || !slides || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر إضافة الصور.' };
  const { data: existing, error: readError } = await auth.supabase.from('storefront_banner_images').select('sort_order').eq('banner_id', id).order('sort_order', { ascending: false });
  if (readError || !existing || existing.length + slides.length > 20) return { ok: false, message: 'يمكن أن تحتوي الحملة على 20 صورة كحد أقصى.' };
  const { error } = await auth.supabase.from('storefront_banner_images').insert(slides.map((slide, index) => ({ ...slide, banner_id: id, sort_order: (existing[0]?.sort_order ?? -1) + index + 1 })));
  if (error) return { ok: false, message: 'تعذر حفظ الصور المضافة في قاعدة البيانات.' };
  refresh();
  return { ok: true, message: 'تمت إضافة الصور إلى الحملة.' };
}

export async function updateBannerImage(id: string, input: SlideInput) {
  const auth = await manager();
  const slide = cleanSlides([input])?.[0];
  if (!auth || !slide || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر تحديث الصورة.' };
  const { data: previous } = await auth.supabase.from('storefront_banner_images').select('banner_id,storage_path,mobile_storage_path,active').eq('id', id).maybeSingle();
  if (!previous) return { ok: false, message: 'الصورة غير موجودة.' };
  const { error } = await auth.supabase.from('storefront_banner_images').update({
    storage_path: slide.storage_path,
    mobile_storage_path: slide.mobile_storage_path,
    title: slide.title,
    description: slide.description,
    href: slide.href,
    active: previous.active,
    updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر حفظ بيانات الصورة.' };
  if (previous.storage_path !== input.path) {
    const { data: campaign } = await auth.supabase.from('storefront_banners').select('storage_path').eq('id', previous.banner_id).maybeSingle();
    if (campaign?.storage_path === previous.storage_path) {
      const { error: campaignError } = await auth.supabase.from('storefront_banners').update({ storage_path: input.path, updated_at: new Date().toISOString() }).eq('id', previous.banner_id);
      if (campaignError) {
        refresh();
        return { ok: true, message: 'حُفظت الصورة، وتعذر تحديث المسار الاحتياطي للحملة؛ احتُفظ بالملف السابق.' };
      }
    }
  }
  const oldPaths = [previous.storage_path, previous.mobile_storage_path].filter((path): path is string => Boolean(path));
  const newPaths = [input.path, input.mobilePath].filter((path): path is string => Boolean(path));
  const removed = oldPaths.filter((path) => !newPaths.includes(path));
  if (removed.length) {
    const { error: cleanupError } = await auth.supabase.storage.from('dream-storefront').remove(removed);
    if (cleanupError) { refresh(); return { ok: true, message: 'حُفظ التعديل، لكن تعذر تنظيف ملف الصورة القديم من Storage.' }; }
  }
  refresh();
  return { ok: true, message: 'تم تحديث الصورة.' };
}

export async function deleteBannerImage(id: string) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر حذف الصورة.' };
  const { data: image } = await auth.supabase.from('storefront_banner_images').select('banner_id,storage_path,mobile_storage_path').eq('id', id).maybeSingle();
  if (!image) return { ok: false, message: 'الصورة غير موجودة.' };
  const { count } = await auth.supabase.from('storefront_banner_images').select('id', { count: 'exact', head: true }).eq('banner_id', image.banner_id);
  if ((count ?? 0) <= 1) return { ok: false, message: 'يجب أن تحتوي الحملة على صورة واحدة على الأقل. احذف الحملة كاملة إذا لم تعد مطلوبة.' };
  const { error } = await auth.supabase.from('storefront_banner_images').delete().eq('id', id);
  if (error) return { ok: false, message: 'تعذر حذف الصورة من الحملة.' };
  const { data: campaign } = await auth.supabase.from('storefront_banners').select('storage_path').eq('id', image.banner_id).maybeSingle();
  let keepOldPath = false;
  if (campaign?.storage_path === image.storage_path) {
    const { data: nextSlide } = await auth.supabase.from('storefront_banner_images').select('storage_path').eq('banner_id', image.banner_id).order('sort_order').limit(1).maybeSingle();
    if (nextSlide) {
      const { error: campaignError } = await auth.supabase.from('storefront_banners').update({ storage_path: nextSlide.storage_path, updated_at: new Date().toISOString() }).eq('id', image.banner_id);
      keepOldPath = Boolean(campaignError);
    }
  }
  const paths = [image.storage_path, image.mobile_storage_path].filter((path): path is string => Boolean(path) && (!keepOldPath || path !== image.storage_path));
  const { error: cleanupError } = paths.length ? await auth.supabase.storage.from('dream-storefront').remove(paths) : { error: null };
  refresh();
  if (keepOldPath || cleanupError) return { ok: true, message: 'حُذفت الصورة من الحملة، لكن تعذر تنظيف أحد ملفات Storage؛ الملف غير مستخدم في العرض.' };
  return { ok: true, message: 'تم حذف الصورة.' };
}

export async function reorderBannerImages(bannerId: string, orderedIds: string[]) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(bannerId) || !Array.isArray(orderedIds) || orderedIds.length > 20 || orderedIds.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) return { ok: false, message: 'تعذر تغيير الترتيب.' };
  const { data: current, error: readError } = await auth.supabase.from('storefront_banner_images').select('id').eq('banner_id', bannerId);
  if (readError || current?.length !== orderedIds.length || new Set(orderedIds).size !== orderedIds.length || current.some((row) => !orderedIds.includes(row.id))) return { ok: false, message: 'قائمة الصور تغيّرت. حدّث الصفحة وحاول مجددًا.' };
  for (const [sort_order, id] of orderedIds.entries()) {
    const { error } = await auth.supabase.from('storefront_banner_images').update({ sort_order }).eq('id', id).eq('banner_id', bannerId);
    if (error) return { ok: false, message: 'تعذر حفظ ترتيب الصور.' };
  }
  refresh();
  return { ok: true, message: 'تم حفظ ترتيب الصور.' };
}

export async function toggleBanner(id: string, active: boolean) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id) || typeof active !== 'boolean') return { ok: false, message: 'تعذر تغيير الحالة.' };
  const { error } = await auth.supabase.from('storefront_banners').update({ active, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر تغيير الحالة.' };
  refresh();
  return { ok: true, message: active ? 'تم تفعيل الحملة.' : 'تم إيقاف الحملة.' };
}

export async function toggleBannerImage(id: string, active: boolean) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id) || typeof active !== 'boolean') return { ok: false, message: 'تعذر تغيير حالة الصورة.' };
  const { error } = await auth.supabase.from('storefront_banner_images').update({ active, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { ok: false, message: 'تعذر تغيير حالة الصورة.' };
  refresh();
  return { ok: true, message: active ? 'تم تفعيل الصورة.' : 'تم إيقاف الصورة.' };
}

export async function deleteBanner(id: string) {
  const auth = await manager();
  if (!auth || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: 'تعذر حذف الحملة.' };
  const { data: images } = await auth.supabase.from('storefront_banner_images').select('storage_path,mobile_storage_path').eq('banner_id', id);
  const { data: campaign } = await auth.supabase.from('storefront_banners').select('storage_path').eq('id', id).maybeSingle();
  if (!campaign) return { ok: false, message: 'الحملة غير موجودة.' };
  const { error } = await auth.supabase.from('storefront_banners').delete().eq('id', id);
  if (error) return { ok: false, message: 'تعذر حذف الحملة.' };
  const paths = new Set([campaign.storage_path, ...(images ?? []).flatMap((image) => [image.storage_path, image.mobile_storage_path])].filter((path): path is string => Boolean(path) && path.startsWith('banners/')));
  const { error: cleanupError } = paths.size ? await auth.supabase.storage.from('dream-storefront').remove([...paths]) : { error: null };
  refresh();
  if (cleanupError) return { ok: true, message: 'حُذفت الحملة، لكن تعذر تنظيف بعض ملفاتها من Storage.' };
  return { ok: true, message: 'تم حذف الحملة وصورها.' };
}
