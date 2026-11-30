export const orderStatusLabels: Record<string, string> = {
  new: 'طلب جديد',
  pending_review: 'بانتظار المراجعة',
  confirmed: 'تم التأكيد',
  preparing: 'قيد التجهيز',
  ready: 'جاهز للشحن',
  shipped: 'خرج للتوصيل',
  completed: 'تم التسليم',
  cancelled: 'ملغي',
  rejected: 'مرفوض',
};

export const paymentMethodLabels: Record<string, string> = {
  instapay: 'تحويل عبر إنستا باي',
  vodafone_cash: 'تحويل عبر فودافون كاش',
  cash_on_delivery: 'الدفع عند الاستلام',
};

export const paymentStatusLabels: Record<string, string> = {
  pending: 'بانتظار الدفع أو تأكيده',
  under_review: 'قيد مراجعة الإيصال',
  approved: 'تم تأكيد الدفع',
  rejected: 'الإيصال مرفوض، يرجى رفع إيصال صحيح',
  refunded: 'تم رد المبلغ',
};

export function displayOrderEventNote(note: string | null, status: string) {
  if (!note) return '';
  // Older database events were saved with a broken text encoding.
  if (/[ÃØÙ]/.test(note)) {
    if (status === 'new') return 'تم تسجيل الطلب واختيار وسيلة الدفع.';
    if (status === 'confirmed') return 'تم اعتماد التحويل وتأكيد الطلب.';
    return `تم تحديث حالة الطلب إلى: ${orderStatusLabels[status] ?? 'حالة محدثة'}.`;
  }
  return note;
}
