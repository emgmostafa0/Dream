'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const itemsSchema = z.array(z.object({
  product_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(100000),
})).min(1).max(100);

const quoteInput = z.object({ items: itemsSchema });
const submissionInput = z.object({
  items: itemsSchema,
  expectedQuote: z.array(z.object({
    product_id: z.string().uuid(),
    quantity: z.number().int().min(1).max(100000),
    minimum_quantity: z.number().int().min(1),
    unit_price: z.number().finite().nonnegative(),
  })).min(1).max(100),
  notes: z.string().trim().max(2000),
  idempotencyKey: z.string().uuid(),
  paymentMethod: z.enum(['instapay', 'vodafone_cash', 'cash_on_delivery']),
  couponCode: z.string().trim().max(32).optional(),
  profile: z.object({
    business_name: z.string().trim().max(160).optional(),
    business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']).optional(),
    tax_number: z.string().trim().max(60).optional(),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().max(100).optional(),
    phone: z.string().trim().regex(/^[+0-9][0-9+() -]{6,23}$/).optional(),
  }),
});

export type WholesaleQuoteLine = {
  product_id: string;
  sku: string;
  name: string;
  quantity: number;
  minimum_quantity: number;
  unit_price: number | null;
  line_total: number | null;
};

export async function getWholesaleOrderQuote(input: unknown): Promise<{ ok: boolean; lines?: WholesaleQuoteLine[]; message?: string }> {
  const parsed = quoteInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'بيانات السلة غير صالحة. ارجع إلى السلة وعدّل المنتجات.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'الاتصال بقاعدة البيانات غير متاح.' };
  const { data: { user } } = await supabase.auth.getUser();
  let lines: WholesaleQuoteLine[] | null = null;
  if (user) {
    const { data, error } = await supabase.rpc('get_business_order_quote', {
      p_items: parsed.data.items,
    });
    if (!error && Array.isArray(data)) {
      lines = data.map((row) => ({
        ...row,
        unit_price: row.unit_price == null ? null : Number(row.unit_price),
        line_total: row.line_total == null ? null : Number(row.line_total),
      })) as WholesaleQuoteLine[];
    }
  }

  // Public catalog prices are safe to show before sign-in; the order itself still requires a merchant account.
  if (!lines) {
    const quantities = new Map<string, number>();
    for (const item of parsed.data.items) quantities.set(item.product_id, (quantities.get(item.product_id) ?? 0) + item.quantity);
    const { data, error } = await supabase
      .from('products')
      .select('id,sku,name,min_order_qty,public_price')
      .in('id', [...quantities.keys()])
      .eq('active', true);
    if (error) return { ok: false, message: 'تعذر قراءة أسعار المنتجات الحالية. أعد المحاولة.' };
    lines = (data ?? []).map((product) => {
      const quantity = quantities.get(product.id) ?? 0;
      const unitPrice = product.public_price == null ? null : Number(product.public_price);
      return {
        product_id: product.id,
        sku: product.sku,
        name: product.name,
        quantity,
        minimum_quantity: product.min_order_qty,
        unit_price: unitPrice,
        line_total: unitPrice == null ? null : Number((unitPrice * quantity).toFixed(2)),
      };
    });
  }
  const requestedProductIds = new Set(parsed.data.items.map((item) => item.product_id));
  if (lines.length !== requestedProductIds.size) return { ok: false, message: 'أحد المنتجات لم يعد متاحًا في الكتالوج. راجع السلة.' };
  return { ok: true, lines };
}

export type WholesaleOrderResult = { ok: boolean; orderId?: string; paymentId?: string; total?: number; message: string };

export async function submitWholesaleOrder(input: unknown): Promise<WholesaleOrderResult> {
  const parsed = submissionInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'راجع السلة وبيانات التاجر قبل الإرسال.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'الاتصال بقاعدة البيانات غير مهيأ.' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'انتهت الجلسة. سجل الدخول ثم أعد المحاولة.' };

  const [{ data: account, error: accountError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from('business_accounts').select('id,business_name,business_type,tax_number,address,city').eq('profile_id', user.id).maybeSingle(),
    supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle(),
  ]);
  if (accountError || profileError || !account || !profile) return { ok: false, message: 'تعذر قراءة بيانات حسابك. لم يتم إنشاء الطلب.' };
  const saved = {
    business_name: parsed.data.profile.business_name ?? account.business_name,
    business_type: parsed.data.profile.business_type ?? account.business_type,
    tax_number: parsed.data.profile.tax_number ?? account.tax_number ?? '',
    address: parsed.data.profile.address ?? account.address ?? '',
    city: parsed.data.profile.city ?? account.city ?? '',
    phone: parsed.data.profile.phone ?? profile.phone ?? '',
  };
  const complete = z.object({
    business_name: z.string().trim().min(2).max(160),
    business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']),
    tax_number: z.string().max(60),
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^[+0-9][0-9+() -]{6,23}$/),
  }).safeParse(saved);
  const hasProfileChanges = complete.success && (
    complete.data.business_name !== account.business_name
    || complete.data.business_type !== account.business_type
    || complete.data.tax_number !== (account.tax_number ?? '')
    || complete.data.address !== (account.address ?? '')
    || complete.data.city !== (account.city ?? '')
    || complete.data.phone !== (profile.phone ?? ''));
  if (hasProfileChanges) {
    const { error } = await supabase.rpc('update_own_business_checkout_profile', {
      p_business_name: complete.data.business_name,
      p_business_type: complete.data.business_type,
      p_tax_number: complete.data.tax_number || null,
      p_address: complete.data.address,
      p_city: complete.data.city,
      p_phone: complete.data.phone,
    });
    if (error) return { ok: false, message: 'تعذر حفظ بياناتك في حساب التاجر. لم يتم إنشاء الطلب.' };
  }

  const { data, error } = await supabase.rpc('create_business_checkout_order', {
    p_items: parsed.data.items,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_expected_quote: parsed.data.expectedQuote,
    p_notes: parsed.data.notes || null,
    p_payment_method: parsed.data.paymentMethod,
    p_coupon_code: parsed.data.couponCode || null,
  });
  const checkout = Array.isArray(data) ? data[0] : null;
  const orderId = checkout?.order_id;
  if (error || !orderId) {
    return { ok: false, message: error?.code === '22023'
      ? error.message.includes('checkout profile is incomplete')
        ? 'أكمل بيانات التواصل والتسليم المطلوبة؛ السلة محفوظة كما هي.'
        : error.message.includes('discount code')
          ? 'كود الخصم لم يعد صالحًا. تحقق منه مرة أخرى قبل الإرسال.'
          : error.message.includes('not configured') || error.message.includes('disabled')
            ? 'وسيلة الدفع هذه غير مفعلة حاليًا. اختر وسيلة أخرى أو تواصل مع الإدارة.'
            : 'تغير سعر أو توفر أحد المنتجات، أو لم تتحقق الكمية الدنيا. ارجع لمراجعة الطلب.'
      : 'تعذر إنشاء الطلب. لم يُسجل أي تحصيل مالي، ويمكنك إعادة المحاولة دون فقد السلة.' };
  }

  revalidatePath('/orders');
  revalidatePath('/account/orders');
  revalidatePath('/account/profile');
  revalidatePath('/account');
  revalidatePath('/admin/orders');
  return { ok: true, orderId, paymentId: checkout.payment_id as string, total: Number(checkout.total), message: 'تم تسجيل طلبك.' };
}

export async function validateCheckoutDiscount(input: { code: string; subtotal: number }) {
  const code = z.string().trim().max(32).safeParse(input?.code);
  const subtotal = z.number().finite().min(0).safeParse(input?.subtotal);
  if (!code.success || !subtotal.success) return { valid: false, discountAmount: 0, message: 'أدخل كود خصم صالحًا.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { valid: false, discountAmount: 0, message: 'الاتصال بقاعدة البيانات غير متاح.' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { valid: false, discountAmount: 0, message: 'سجل الدخول للتحقق من كود الخصم.' };
  const { data, error } = await supabase.rpc('preview_checkout_discount', { p_code: code.data, p_subtotal: subtotal.data });
  const preview = Array.isArray(data) ? data[0] : null;
  if (error || !preview) return { valid: false, discountAmount: 0, message: 'تعذر التحقق من الكود. أعد المحاولة.' };
  const valid = Boolean(preview.valid);
  const databaseMessage = String(preview.message ?? '');
  const message = /[ÃØÙ]/.test(databaseMessage)
    ? valid ? 'تم التحقق من كود الخصم.' : 'كود الخصم غير صالح أو انتهت صلاحيته أو استُنفدت مرات استخدامه.'
    : databaseMessage;
  return { valid, discountAmount: Number(preview.discount_amount ?? 0), message };
}
