'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const productInput = z.object({ id: z.string().uuid().optional(), sku: z.string().trim().min(1).max(80), barcode: z.string().trim().max(100).optional(), name: z.string().trim().min(1).max(180), brand: z.string().trim().max(120).optional(), description: z.string().trim().max(5000).optional(), category_id: z.preprocess((value) => value === '' ? undefined : value, z.string().uuid().optional()), min_order_qty: z.coerce.number().int().min(1).max(100000), active: z.enum(['on']).optional() });
const categoryInput = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(140), slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160), active: z.enum(['on']).optional() });

async function staffClient(roles: string[]) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/admin?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin');
  const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error || !profile || (profile.role !== 'super_admin' && !roles.includes(profile.role))) redirect('/admin?error=permission');
  return supabase;
}

export async function saveProduct(formData: FormData) {
  const parsed = productInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/products/new?error=validation');
  const supabase = await staffClient(['owner', 'admin', 'warehouse']);
  const { id, active, ...fields } = parsed.data;
  const editorPath = id ? `/admin/products/${id}` : '/admin/products/new';
  if (fields.barcode) {
    const { data: duplicate, error: lookupError } = await supabase.from('products').select('id').eq('barcode', fields.barcode).neq('id', id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
    if (lookupError) redirect(`${editorPath}?error=barcode-check&barcode=${encodeURIComponent(fields.barcode)}`);
    if (duplicate) redirect(`${editorPath}?error=barcode-duplicate&barcode=${encodeURIComponent(fields.barcode)}`);
  }
  const values = { ...fields, barcode: fields.barcode || null, brand: fields.brand || null, description: fields.description || null, category_id: fields.category_id || null, active: Boolean(active) };
  const result = id ? await supabase.from('products').update(values).eq('id', id) : await supabase.from('products').insert(values);
  if (result.error) redirect(`${editorPath}?error=${result.error.code === '23505' && /barcode/i.test(result.error.message) ? 'barcode-duplicate' : 'save'}${fields.barcode ? `&barcode=${encodeURIComponent(fields.barcode)}` : ''}`);
  revalidatePath('/products'); revalidatePath('/categories'); revalidatePath('/admin/products');
  redirect('/admin/products?success=product');
}

export async function saveCategory(formData: FormData) {
  const parsed = categoryInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/categories/new?error=validation');
  const supabase = await staffClient(['owner', 'admin']);
  const { id, active, ...fields } = parsed.data;
  const values = { ...fields, active: Boolean(active) };
  const result = id ? await supabase.from('categories').update(values).eq('id', id) : await supabase.from('categories').insert(values);
  if (result.error) redirect('/admin/categories/new?error=save');
  revalidatePath('/categories'); revalidatePath('/products'); revalidatePath('/admin/categories');
  redirect('/admin/categories?success=category');
}
