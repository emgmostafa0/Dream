'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const optionalMoney = z.preprocess((value) => value === '' ? null : value, z.coerce.number().min(0).max(9999999999.99).nullable().optional());
const productInput = z.object({ id: z.string().uuid().optional(), sku: z.string().trim().min(1).max(80), barcode: z.string().trim().max(100).optional(), name: z.string().trim().min(1).max(180), name_en: z.string().trim().max(180).optional(), brand: z.string().trim().max(120).optional(), description: z.string().trim().max(5000).optional(), category_id: z.preprocess((value) => value === '' ? undefined : value, z.string().uuid().optional()), min_order_qty: z.coerce.number().int().min(1).max(100000), public_price: optionalMoney, cost_price: optionalMoney, active: z.enum(['on']).optional(), featured: z.enum(['on']).optional() });
const categoryInput = z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(1).max(140), name_en: z.string().trim().max(140).optional(), slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160), description: z.string().trim().max(3000).optional(), parent_id: z.preprocess((value) => value === '' ? null : value, z.string().uuid().nullable().optional()), sort_order: z.coerce.number().int().min(0).max(100000).default(0), active: z.enum(['on']).optional() });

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
  const costWasSubmitted = formData.has('cost_price');
  const parsed = productInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/products/new?error=validation');
  const actor = await staffClient(['owner', 'admin', 'warehouse']);
  const supabase = actor.supabase;
  const { id, active, featured, cost_price, ...fields } = parsed.data;
  if (costWasSubmitted && actor.role !== 'super_admin' && actor.role !== 'owner' && actor.role !== 'admin') redirect(`${id ? `/admin/products/${id}` : '/admin/products/new'}?error=cost-permission`);
  const editorPath = id ? `/admin/products/${id}` : '/admin/products/new';
  if (fields.barcode) {
    const { data: duplicate, error: lookupError } = await supabase.from('products').select('id').eq('barcode', fields.barcode).neq('id', id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
    if (lookupError) redirect(`${editorPath}?error=barcode-check&barcode=${encodeURIComponent(fields.barcode)}`);
    if (duplicate) redirect(`${editorPath}?error=barcode-duplicate&barcode=${encodeURIComponent(fields.barcode)}`);
  }
  const values = { ...fields, name_en: fields.name_en || null, barcode: fields.barcode || null, brand: fields.brand || null, description: fields.description || null, category_id: fields.category_id || null, public_price: fields.public_price ?? null, active: Boolean(active), featured: Boolean(featured) };
  const result = id ? await supabase.from('products').update(values).eq('id', id).select('id').single() : await supabase.from('products').insert(values).select('id').single();
  if (result.error) redirect(`${editorPath}?error=${result.error.code === '23505' && /barcode/i.test(result.error.message) ? 'barcode-duplicate' : 'save'}${fields.barcode ? `&barcode=${encodeURIComponent(fields.barcode)}` : ''}`);
  if (costWasSubmitted) {
    const { error: costError } = await supabase.rpc('update_product_cost', { p_product_id: result.data.id, p_cost_price: cost_price ?? null });
    if (costError) redirect(`/admin/products/${result.data.id}?error=cost-save`);
  }
  revalidatePath('/products'); revalidatePath('/categories'); revalidatePath('/admin/products');
  redirect(`/admin/products/${result.data.id}?success=product`);
}

export async function saveCategory(formData: FormData) {
  const parsed = categoryInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/categories/new?error=validation');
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
  const values = { ...fields, name_en: fields.name_en || null, description: fields.description || null, parent_id: fields.parent_id || null, active: Boolean(active) };
  const result = id ? await supabase.from('categories').update(values).eq('id', id).select('id').single() : await supabase.from('categories').insert(values).select('id').single();
  if (result.error) redirect('/admin/categories/new?error=save');
  revalidatePath('/categories'); revalidatePath('/products'); revalidatePath('/admin/categories');
  redirect(`/admin/categories/${result.data.id}?success=category`);
}
