'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const adjustmentSchema = z.object({
  warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  direction: z.enum(['adjustment_in', 'adjustment_out']),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  unit_cost: z.preprocess((value) => value === '' ? null : value, z.coerce.number().min(0).max(999_999_999_999.99).nullable().optional()),
  notes: z.string().trim().max(1000).optional(),
  idempotency_key: z.string().uuid(),
});

const transferSchema = z.object({
  source_warehouse_id: z.string().uuid(),
  destination_warehouse_id: z.string().uuid(),
  product_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  notes: z.string().trim().max(1000).optional(),
  idempotency_key: z.string().uuid(),
}).refine((input) => input.source_warehouse_id !== input.destination_warehouse_id);

async function actorClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/admin/inventory?error=connection');
  const { data: { user }, error } = await supabase.auth.getUser();
  if (isTransientError(error)) redirect('/admin/inventory?error=connection');
  if (!user) redirect('/account?next=/admin/inventory');
  return supabase;
}

function errorType(error?: { code?: string; message?: string; status?: number }) {
  if (error?.code === '42501') return 'permission';
  if (error?.code === '22023') return 'stock';
  if (isTransientError(error)) return 'connection';
  return 'save';
}

function isTransientError(error?: { message?: string; status?: number } | null) {
  if (!error) return false;
  if (typeof error.status === 'number' && (error.status === 0 || error.status >= 500)) return true;
  return /fetch failed|network|connection (?:closed|reset)|timed out|timeout|temporarily unavailable|gateway/i.test(error.message ?? '');
}

async function waitBeforeRetry(attempt: number) {
  await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
}

export async function recordInventoryAdjustment(formData: FormData): Promise<void> {
  const parsed = adjustmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/inventory?error=validation');
  const supabase = await actorClient();
  const adjustment = parsed.data;
  const delta = adjustment.direction === 'adjustment_in' ? adjustment.quantity : -adjustment.quantity;
  let error = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await supabase.rpc('record_inventory_adjustment', {
      p_warehouse_id: adjustment.warehouse_id,
      p_product_id: adjustment.product_id,
      p_quantity_delta: delta,
      p_reason: adjustment.direction,
      p_idempotency_key: adjustment.idempotency_key,
      p_unit_cost: adjustment.unit_cost ?? null,
      p_notes: adjustment.notes || null,
    });
    error = result.error;
    if (!error || !isTransientError(error)) break;
    console.error('Inventory adjustment RPC failed:', { code: error.code, message: error.message, attempt: attempt + 1 });
    if (attempt < 2) await waitBeforeRetry(attempt);
  }
  if (error) {
    console.error('Inventory adjustment was not confirmed:', { code: error.code, message: error.message });
    redirect(`/admin/inventory?error=${errorType(error)}`);
  }
  revalidatePath('/admin/inventory');
  revalidatePath('/admin');
  redirect('/admin/inventory?success=adjustment');
}

export async function transferInventory(formData: FormData): Promise<void> {
  const parsed = transferSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/inventory?error=validation');
  const supabase = await actorClient();
  const transfer = parsed.data;
  let error = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await supabase.rpc('transfer_inventory', {
      p_source_warehouse_id: transfer.source_warehouse_id,
      p_destination_warehouse_id: transfer.destination_warehouse_id,
      p_product_id: transfer.product_id,
      p_quantity: transfer.quantity,
      p_idempotency_key: transfer.idempotency_key,
      p_notes: transfer.notes || null,
    });
    error = result.error;
    if (!error || !isTransientError(error)) break;
    console.error('Inventory transfer RPC failed:', { code: error.code, message: error.message, attempt: attempt + 1 });
    if (attempt < 2) await waitBeforeRetry(attempt);
  }
  if (error) {
    console.error('Inventory transfer was not confirmed:', { code: error.code, message: error.message });
    redirect(`/admin/inventory?error=${errorType(error)}`);
  }
  revalidatePath('/admin/inventory');
  revalidatePath('/admin');
  redirect('/admin/inventory?success=transfer');
}
