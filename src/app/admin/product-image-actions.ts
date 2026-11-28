'use server';

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function getManager() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin', 'owner', 'admin', 'warehouse'].includes(profile.role)) return null;
  return supabase;
}

export async function saveProductImageReferences(productId: string, paths: string[]) {
  const supabase = await getManager();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(productId) || paths.length > 20 || paths.some((path) => !path.startsWith(`products/${productId}/`) || path.includes('..'))) {
    return { ok: false, message: 'لا تملك صلاحية إضافة صور لهذا المنتج.' };
  }
  const { data: current, error: readError } = await supabase.from('product_images').select('id,storage_path').eq('product_id', productId);
  if (readError) return { ok: false, message: 'تعذرت قراءة صور المنتج.' };
  const existing = new Set((current ?? []).map((image) => image.storage_path));
  const newPaths = paths.filter((path) => !existing.has(path));
  if (newPaths.length) {
    const { error } = await supabase.from('product_images').insert(newPaths.map((storage_path) => ({ product_id: productId, storage_path, alt_text: 'صورة المنتج' })));
    if (error) return { ok: false, message: 'تعذر ربط الصور بالمنتج.' };
  }
  const { data: all, error } = await supabase.from('product_images').select('id,storage_path,sort_order').eq('product_id', productId).order('sort_order');
  if (error) return { ok: false, message: 'تم رفع الصور لكن تعذر ترتيبها.' };
  const ordered = [...(all ?? [])].sort((a, b) => paths.indexOf(a.storage_path) - paths.indexOf(b.storage_path));
  for (let index = 0; index < ordered.length; index++) {
    const row = ordered[index];
    if (row.sort_order !== index) {
      const { error: updateError } = await supabase.from('product_images').update({ sort_order: index }).eq('id', row.id);
      if (updateError) return { ok: false, message: 'تم حفظ الصور لكن تعذر تحديث ترتيبها.' };
    }
  }
  revalidatePath('/'); revalidatePath('/products'); revalidatePath(`/products/${productId}`); revalidatePath(`/admin/products/${productId}`);
  return { ok: true, message: 'تم حفظ صور المنتج وترتيبها.' };
}

export async function reorderProductImages(productId: string, imageIds: string[]) {
  const supabase = await getManager();
  if (!supabase || !/^[0-9a-f-]{36}$/i.test(productId) || imageIds.length > 20) return { ok: false, message: 'تعذر تحديث ترتيب الصور.' };
  for (let sort_order = 0; sort_order < imageIds.length; sort_order++) {
    const { error } = await supabase.from('product_images').update({ sort_order }).eq('id', imageIds[sort_order]).eq('product_id', productId);
    if (error) return { ok: false, message: 'تعذر تحديث ترتيب الصور.' };
  }
  revalidatePath('/'); revalidatePath('/products'); revalidatePath(`/products/${productId}`); revalidatePath(`/admin/products/${productId}`);
  return { ok: true, message: 'تم حفظ الترتيب. الصورة الأولى هي الرئيسية.' };
}

export async function deleteProductImage(productId: string, imageId: string) {
  const supabase = await getManager();
  if (!supabase) return { ok: false, message: 'لا تملك صلاحية حذف الصور.' };
  const { data: image, error: lookupError } = await supabase.from('product_images').select('storage_path').eq('id', imageId).eq('product_id', productId).maybeSingle();
  if (lookupError || !image) return { ok: false, message: 'الصورة غير موجودة أو تعذر التحقق منها.' };
  const { error: refError } = await supabase.from('product_images').delete().eq('id', imageId).eq('product_id', productId);
  if (refError) return { ok: false, message: 'تعذر حذف مرجع الصورة.' };
  const { data: remaining, error: remainingError } = await supabase.from('product_images').select('id,sort_order').eq('product_id', productId).order('sort_order');
  if (!remainingError) for (let index = 0; index < (remaining ?? []).length; index++) {
    const item = remaining![index];
    if (item.sort_order !== index) await supabase.from('product_images').update({ sort_order: index }).eq('id', item.id);
  }
  const { count, error: usageError } = await supabase.from('product_images').select('id', { count: 'exact', head: true }).eq('storage_path', image.storage_path);
  if (!usageError && count === 0 && image.storage_path.startsWith(`products/${productId}/`)) {
    const { error: storageError } = await supabase.storage.from('product-images').remove([image.storage_path]);
    if (storageError) return { ok: true, message: 'حُذف ربط الصورة، لكن تعذر حذف الملف من التخزين.' };
  }
  revalidatePath('/'); revalidatePath('/products'); revalidatePath(`/products/${productId}`); revalidatePath(`/admin/products/${productId}`);
  return { ok: true, message: 'تم حذف الصورة.' };
}
