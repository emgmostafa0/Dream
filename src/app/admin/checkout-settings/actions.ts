'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

async function staff(roles: string[]) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect('/admin?error=connection');
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin/checkout-settings');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || (profile.role !== 'super_admin' && !roles.includes(profile.role))) redirect('/admin?error=permission');
  return { supabase, user, role: profile.role };
}

export async function saveCheckoutPaymentSettings(formData: FormData) {
  const schema = z.object({
    instapay_account: z.string().trim().max(120),
    vodafone_cash_number: z.string().trim().max(30),
    office_phone: z.string().trim().max(30),
    delivery_fee: z.coerce.number().finite().min(0).max(999999),
    cash_on_delivery_enabled: z.enum(['on']).optional(),
  });
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/checkout-settings?error=validation');
  const { supabase, user } = await staff(['owner', 'admin', 'finance']);
  const { error } = await supabase.from('checkout_payment_settings').update({
    instapay_account: parsed.data.instapay_account || null,
    vodafone_cash_number: parsed.data.vodafone_cash_number || null,
    office_phone: parsed.data.office_phone || null,
    delivery_fee: parsed.data.delivery_fee,
    cash_on_delivery_enabled: Boolean(parsed.data.cash_on_delivery_enabled),
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  }).eq('id', true);
  if (error) redirect('/admin/checkout-settings?error=save');
  revalidatePath('/checkout/payment');
  revalidatePath('/admin/checkout-settings');
  redirect('/admin/checkout-settings?saved=settings');
}

export async function createDiscountCoupon(formData: FormData) {
  const schema = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/),
    discount_type: z.enum(['percent', 'fixed']),
    discount_value: z.coerce.number().finite().positive().max(1000000),
    min_subtotal: z.coerce.number().finite().min(0).max(1000000),
    max_redemptions: z.preprocess((value) => value === '' ? null : value, z.coerce.number().int().positive().nullable()),
  }).refine((value) => value.discount_type !== 'percent' || value.discount_value <= 100, { path: ['discount_value'] });
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/checkout-settings?error=coupon-validation');
  const { supabase, user } = await staff(['owner', 'admin', 'finance']);
  const { error } = await supabase.from('discount_coupons').insert({ ...parsed.data, created_by: user.id });
  if (error) redirect(`/admin/checkout-settings?error=${error.code === '23505' ? 'coupon-duplicate' : 'coupon-save'}`);
  revalidatePath('/admin/checkout-settings');
  redirect('/admin/checkout-settings?saved=coupon');
}

export async function setDiscountCouponActive(formData: FormData) {
  const parsed = z.object({ code: z.string().trim().regex(/^[A-Z0-9_-]{3,32}$/), active: z.enum(['true', 'false']) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/checkout-settings?error=coupon');
  const { supabase } = await staff(['owner', 'admin', 'finance']);
  const { error } = await supabase.from('discount_coupons').update({ active: parsed.data.active === 'true' }).eq('code', parsed.data.code);
  if (error) redirect('/admin/checkout-settings?error=coupon-save');
  revalidatePath('/admin/checkout-settings');
  redirect('/admin/checkout-settings?saved=coupon');
}

export async function updateOrderStatus(formData: FormData) {
  const parsed = z.object({
    order_id: z.string().uuid(),
    status: z.enum(['pending_review', 'confirmed', 'preparing', 'ready', 'shipped', 'completed', 'cancelled']),
    note: z.string().trim().max(500),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/orders?error=status');
  const { supabase } = await staff(['owner', 'admin', 'sales', 'warehouse']);
  const { error } = await supabase.rpc('update_business_order_status', {
    p_order_id: parsed.data.order_id,
    p_status: parsed.data.status,
    p_note: parsed.data.note || null,
  });
  if (error) redirect(`/admin/orders/${parsed.data.order_id}?error=status`);
  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${parsed.data.order_id}`);
  revalidatePath('/orders');
  revalidatePath('/account/orders');
  redirect(`/admin/orders/${parsed.data.order_id}?status=updated`);
}

export async function reviewPayment(formData: FormData) {
  const parsed = z.object({ payment_id: z.string().uuid(), decision: z.enum(['approved', 'rejected']) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/admin/payments?error=payment');
  const { supabase } = await staff(['owner', 'admin', 'finance']);
  const { data: payment } = await supabase.from('payments').select('order_id').eq('id', parsed.data.payment_id).maybeSingle();
  const { error } = await supabase.rpc('review_business_order_payment', {
    p_payment_id: parsed.data.payment_id,
    p_decision: parsed.data.decision,
  });
  if (error || !payment) redirect('/admin/payments?error=payment');
  revalidatePath('/admin/payments');
  revalidatePath(`/admin/orders/${payment.order_id}`);
  revalidatePath(`/account/orders/${payment.order_id}`);
  redirect('/admin/payments?saved=1');
}
