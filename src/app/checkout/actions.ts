'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const checkoutInput = z.object({
  items: z.array(z.object({ product_id: z.string().uuid(), quantity: z.number().int().positive().max(100000) })).min(1).max(100),
  notes: z.string().max(2000),
  idempotencyKey: z.string().uuid(),
});

export async function submitWholesaleOrder(items: unknown, notes: string, idempotencyKey: string) {
  const parsed = checkoutInput.safeParse({ items, notes, idempotencyKey });
  if (!parsed.success) return { ok: false, message: 'بيانات الطلب غير صالحة. راجع السلة وحاول مرة أخرى.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'الاتصال بـ Supabase غير مهيأ.' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'انتهت الجلسة. سجل الدخول ثم أعد المحاولة.' };
  const { data: orderId, error } = await supabase.rpc('create_business_order', {
    p_items: parsed.data.items,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_notes: parsed.data.notes.trim() || null,
  });
  if (error || !orderId) return { ok: false, message: 'تعذر إنشاء الطلب. تأكد من اعتماد حسابك وتوفر سعر صالح وكميات مطابقة للحد الأدنى.' };
  revalidatePath('/orders'); revalidatePath('/account/orders'); revalidatePath('/admin/orders');
  return { ok: true, orderId, message: 'تم إنشاء الطلب.' };
}
