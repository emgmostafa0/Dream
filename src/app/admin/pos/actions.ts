'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const saleSchema = z.object({
  branchId: z.uuid(),
  warehouseId: z.uuid(),
  customerAccountId: z.uuid().nullable(),
  items: z.array(z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(100000), discount: z.number().min(0).max(999999999) })).min(1).max(100),
  paymentMethod: z.enum(['cash', 'instapay', 'vodafone_cash', 'bank_transfer', 'card']),
  paidAmount: z.number().min(0).max(999999999),
  idempotencyKey: z.uuid(),
  notes: z.string().trim().max(2000).optional(),
});

export type PosSaleResult = { ok: boolean; message: string; invoiceId?: string; invoiceNumber?: string };

export async function completePosSale(input: unknown): Promise<PosSaleResult> {
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'تحقق من بيانات البيع والكميات وطريقة الدفع.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'اتصال قاعدة البيانات غير متاح.' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'انتهت الجلسة. سجل الدخول مرة أخرى.' };
  const sale = parsed.data;
  const { data, error } = await supabase.rpc('create_pos_sale', {
    p_branch_id: sale.branchId,
    p_warehouse_id: sale.warehouseId,
    p_customer_account_id: sale.customerAccountId,
    p_items: sale.items.map((item) => ({ product_id: item.productId, quantity: item.quantity, discount: item.discount })),
    p_payment_method: sale.paymentMethod,
    p_paid_amount: sale.paidAmount,
    p_idempotency_key: sale.idempotencyKey,
    p_notes: sale.notes || null,
  });
  if (error) {
    const message = error.code === '42501' ? 'لا تملك صلاحية اعتماد هذه العملية.' : error.code === '22023' ? 'تعذر اعتماد البيع: تحقق من الرصيد والخصم والمبلغ المدفوع.' : 'تعذر حفظ عملية البيع. لم تُعتمد أي تغييرات.';
    return { ok: false, message };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object' || !('invoice_id' in row) || !('invoice_number' in row)) return { ok: false, message: 'لم تُرجع قاعدة البيانات رقم الفاتورة.' };
  revalidatePath('/admin/pos');
  revalidatePath('/admin/invoices');
  revalidatePath('/admin/inventory');
  return { ok: true, message: 'تم اعتماد البيع وتسجيل الفاتورة وحركة المخزون.', invoiceId: String(row.invoice_id), invoiceNumber: String(row.invoice_number) };
}
