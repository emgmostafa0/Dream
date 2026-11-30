'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function uploadOrderPaymentProof(orderId: string, file: File) {
  if (!z.string().uuid().safeParse(orderId).success) return { ok: false, message: 'رقم الطلب غير صالح.' };
  if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) {
    return { ok: false, message: 'اختر صورة إيصال لا يتجاوز حجمها 5 ميجابايت.' };
  }
  const extensionByType: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const extension = extensionByType[file.type];
  if (!extension) return { ok: false, message: 'الصيغ المدعومة هي JPG وPNG وWebP.' };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'الاتصال بقاعدة البيانات غير متاح.' };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'انتهت الجلسة. سجل الدخول ثم أعد رفع الإيصال.' };
  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('id,method,status,receipt_path')
    .eq('order_id', orderId)
    .in('method', ['instapay', 'vodafone_cash'])
    .in('status', ['pending', 'rejected', 'under_review'])
    .maybeSingle();
  if (paymentError || !payment) return { ok: false, message: 'لا توجد دفعة تحويل بانتظار إيصال لهذا الطلب.' };

  const path = `${user.id}/${orderId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('order-payment-proofs').upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return { ok: false, message: 'تعذر رفع الصورة. أعد المحاولة وتحقق من اتصال الإنترنت.' };

  const { error: attachError } = await supabase.rpc('attach_order_payment_receipt', {
    p_order_id: orderId,
    p_receipt_path: path,
  });
  if (attachError) {
    await supabase.storage.from('order-payment-proofs').remove([path]);
    return { ok: false, message: 'رُفعت الصورة لكن تعذر ربطها بالطلب. أعد المحاولة.' };
  }
  if (payment.receipt_path && payment.receipt_path !== path) {
    await supabase.storage.from('order-payment-proofs').remove([payment.receipt_path]);
  }

  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath('/admin/payments');
  revalidatePath('/admin/payment-reviews');
  return { ok: true, message: 'تم استلام الإيصال وأُرسل إلى إدارة DREAM للمراجعة.' };
}
