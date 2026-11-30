'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const optionalMoney = z.preprocess((value) => value === '' ? null : value, z.coerce.number().min(0).max(9999999999.99).nullable().optional());
const productInput = z.object({ id: z.string().uuid().optional(), sku: z.string().trim().min(1).max(80), barcode: z.string().trim().max(100).optional(), name: z.string().trim().min(1).max(180), name_en: z.string().trim().max(180).optional(), brand: z.string().trim().max(120).optional(), description: z.string().trim().max(5000).optional(), category_id: z.preprocess((value) => value === '' ? undefined : value, z.string().uuid().optional()), min_order_qty: z.coerce.number().int().min(1).max(100000), public_price: optionalMoney, active: z.enum(['on']).optional(), featured: z.enum(['on']).optional() });
const categoryInput = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(140), name_en: z.string().trim().max(140).optional(), parent_id: z.preprocess((value) => value === '' ? null : value, z.string().uuid().nullable().optional()), sort_order: z.coerce.number().int().min(0).max(100000).default(0), active: z.enum(['on']).optional() });

async function staffClient(roles: string[]) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/admin?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin');
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || !profile || (profile.role !== 'super_admin' && !roles.includes(profile.role))) redirect('/admin?error=permission');
  return { supabase, role: profile.role };
}

export async function saveProduct(formData: FormData) {
  const formId = String(formData.get('id') ?? '');
  const editorPath = /^[0-9a-f-]{36}$/i.test(formId) ? `/admin/products/${formId}` : '/admin/products/new';
  const parsed = productInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`${editorPath}?error=validation`);
  const actor = await staffClient(['owner', 'admin', 'warehouse']);
  const supabase = actor.supabase;
  const { id, active, featured, ...fields } = parsed.data;
  if (active && fields.public_price == null) redirect(`${editorPath}?error=price-required`);
  if (fields.barcode) {
    const { data: duplicate, error: lookupError } = await supabase.from('products').select('id').eq('barcode', fields.barcode).neq('id', id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
    if (lookupError) redirect(`${editorPath}?error=barcode-check&barcode=${encodeURIComponent(fields.barcode)}`);
    if (duplicate) redirect(`${editorPath}?error=barcode-duplicate&barcode=${encodeURIComponent(fields.barcode)}`);
  }
  const values = { ...fields, name_en: fields.name_en || null, barcode: fields.barcode || null, brand: fields.brand || null, description: fields.description || null, category_id: fields.category_id || null, public_price: fields.public_price ?? null, active: Boolean(active), featured: Boolean(featured) };
  const result = id ? await supabase.from('products').update(values).eq('id', id).select('id').single() : await supabase.from('products').insert(values).select('id').single();
  if (result.error) redirect(`${editorPath}?error=${result.error.code === '23505' && /barcode/i.test(result.error.message) ? 'barcode-duplicate' : 'save'}${fields.barcode ? `&barcode=${encodeURIComponent(fields.barcode)}` : ''}`);
  revalidatePath('/products'); revalidatePath('/categories'); revalidatePath('/admin/products');
  redirect(`/admin/products/${result.data.id}?success=product`);
}

export async function deleteProduct(productId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) return { ok: false, message: 'معرّف المنتج غير صالح.' };
  const { supabase } = await staffClient(['owner', 'admin']);
  const { data: images } = await supabase.from('product_images').select('storage_path').eq('product_id', productId);
  const { error } = await supabase.rpc('delete_product_safe', { p_product_id: productId });
  if (error) return { ok: false, message: error.code === '23503' ? 'لا يمكن حذف منتج مرتبط بطلب أو فاتورة أو مخزون. يمكنك إخفاؤه من صفحة التعديل.' : 'تعذر حذف المنتج. حدّث الصفحة وحاول مرة أخرى.' };
  const paths = (images ?? []).map((image) => image.storage_path).filter((path) => path.startsWith(`products/${productId}/`));
  const { error: imageCleanupError } = paths.length ? await supabase.storage.from('product-images').remove(paths) : { error: null };
  revalidatePath('/'); revalidatePath('/products'); revalidatePath('/categories'); revalidatePath('/admin/products');
  return { ok: true, message: imageCleanupError ? 'تم حذف المنتج، لكن تعذر حذف ملفات صوره من التخزين.' : 'تم حذف المنتج.' };
}

export async function duplicateProduct(formData: FormData) {
  const id = String(formData.get('product_id') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/admin/products?error=product');
  const { supabase } = await staffClient(['owner', 'admin', 'warehouse']);
  const { data: product, error: readError } = await supabase.from('products').select('sku,barcode,name,name_en,brand,description,category_id,min_order_qty,public_price,featured').eq('id', id).maybeSingle();
  if (readError || !product) redirect('/admin/products?error=product');
  const suffix = crypto.randomUUID().slice(0, 8).toUpperCase();
  const { data: copy, error } = await supabase.from('products').insert({ ...product, sku: `${product.sku.slice(0, 70)}-COPY-${suffix}`, barcode: null, active: false, featured: false }).select('id').single();
  if (error || !copy) redirect('/admin/products?error=duplicate');
  revalidatePath('/admin/products');
  redirect(`/admin/products/${copy.id}?success=duplicate`);
}

export async function saveCategory(formData: FormData) {
  const formId = String(formData.get('id') ?? '');
  const editorPath = /^[0-9a-f-]{36}$/i.test(formId) ? `/admin/categories/${formId}` : '/admin/categories/new';
  const parsed = categoryInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`${editorPath}?error=validation`);
  const { supabase } = await staffClient(['owner', 'admin']);
  const { id, active, ...fields } = parsed.data;
  if (fields.parent_id && id) {
    const { data: rows, error: treeError } = await supabase.from('categories').select('id,parent_id');
    if (treeError) redirect(`/admin/categories/${id}?error=tree`);
    const parents = new Map((rows ?? []).map((row) => [row.id, row.parent_id]));
    let ancestor: string | null = fields.parent_id;
    const seen = new Set<string>();
    while (ancestor && !seen.has(ancestor)) {
      if (ancestor === id) redirect(`/admin/categories/${id}?error=tree`);
      seen.add(ancestor); ancestor = parents.get(ancestor) ?? null;
    }
  }
  const values = { name: fields.name, name_en: fields.name_en || null, parent_id: fields.parent_id || null, sort_order: fields.sort_order, active: Boolean(active) };
  const result = id
    ? await supabase.from('categories').update(values).eq('id', id).select('id').single()
    : await supabase.from('categories').insert({ ...values, slug: `category-${crypto.randomUUID().slice(0, 12)}` }).select('id').single();
  if (result.error) redirect(`${id ? `/admin/categories/${id}` : '/admin/categories/new'}?error=save`);
  revalidatePath('/categories'); revalidatePath('/products'); revalidatePath('/admin/categories');
  redirect(`/admin/categories/${result.data.id}?success=category`);
}

export async function saveCategoryImagePath(categoryId: string, path: string) {
  if (!/^[0-9a-f-]{36}$/i.test(categoryId) || !new RegExp(`^categories/${categoryId}/[0-9a-f-]{36}\\.(jpg|png|webp|avif)$`, 'i').test(path)) return { ok: false, message: 'مسار ملف الصورة غير صالح.' };
  const { supabase } = await staffClient(['owner', 'admin']);
  const { data: previous } = await supabase.from('categories').select('image_path').eq('id', categoryId).maybeSingle();
  if (!previous) return { ok: false, message: 'القسم غير موجود.' };
  const { error } = await supabase.from('categories').update({ image_path: path }).eq('id', categoryId);
  if (error) return { ok: false, message: 'تعذر حفظ مسار الصورة في القسم.' };
  if (previous.image_path && previous.image_path !== path && previous.image_path.startsWith('categories/')) {
    const { count } = await supabase.from('categories').select('id', { count: 'exact', head: true }).eq('image_path', previous.image_path);
    if (count === 0) await supabase.storage.from('dream-storefront').remove([previous.image_path]);
  }
  revalidatePath('/'); revalidatePath('/categories'); revalidatePath(`/categories/${categoryId}`); revalidatePath(`/admin/categories/${categoryId}`);
  return { ok: true, message: 'تم تحديث صورة القسم.' };
}

export async function deleteCategory(categoryId: string, moveToCategoryId: string | null) {
  if (!/^[0-9a-f-]{36}$/i.test(categoryId) || (moveToCategoryId && !/^[0-9a-f-]{36}$/i.test(moveToCategoryId))) return { ok: false, message: 'بيانات القسم غير صالحة.' };
  const { supabase } = await staffClient(['owner', 'admin']);
  const { data: category } = await supabase.from('categories').select('image_path').eq('id', categoryId).maybeSingle();
  const { error } = await supabase.rpc('delete_category_safe', { p_category_id: categoryId, p_move_to_category_id: moveToCategoryId });
  if (error) return { ok: false, message: error.code === '23503' ? 'القسم مرتبط بمنتجات أو أقسام فرعية. اختر قسمًا بديلًا لنقلها قبل الحذف.' : 'تعذر حذف القسم. تحقق من القسم البديل والارتباطات.' };
  if (category?.image_path?.startsWith('categories/')) {
    const { count } = await supabase.from('categories').select('id', { count: 'exact', head: true }).eq('image_path', category.image_path);
    if (count === 0) await supabase.storage.from('dream-storefront').remove([category.image_path]);
  }
  revalidatePath('/'); revalidatePath('/categories'); revalidatePath('/products'); revalidatePath('/admin/categories');
  return { ok: true, message: 'تم حذف القسم ونقل الارتباطات إلى القسم البديل.' };
}
