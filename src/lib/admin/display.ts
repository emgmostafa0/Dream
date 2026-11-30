import { orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from '@/lib/orders/labels';

const fieldLabels: Record<string, string> = {
  id: 'المعرّف',
  order_number: 'رقم الطلب',
  business_account_id: 'حساب العميل',
  business_name: 'اسم النشاط التجاري',
  customer_name: 'اسم العميل',
  customer_phone: 'هاتف العميل',
  action: 'العملية',
  entity_type: 'نوع السجل',
  entity_id: 'رقم السجل',
  reference_type: 'نوع المرجع',
  reference_id: 'رقم المرجع',
  quantity_delta: 'تغير الكمية',
  reason: 'سبب الحركة',
  details: 'التفاصيل',
  actor_id: 'منفذ العملية',
  manager_profile_id: 'المسؤول',
  assigned_warehouse_id: 'المخزن المخصص',
  job_title: 'المسمى الوظيفي',
  barcode: 'الباركود',
  public_price: 'سعر البيع',
  featured: 'منتج مميز',
  payment_status: 'حالة الدفع',
  invoice_number: 'رقم الفاتورة',
  paid_total: 'المبلغ المدفوع',
  balance_due: 'المبلغ المتبقي',
  discount_type: 'نوع الخصم',
  discount_value: 'قيمة الخصم',
  min_subtotal: 'الحد الأدنى للطلب',
  max_redemptions: 'الحد الأقصى للاستخدام',
  redemption_count: 'مرات الاستخدام',
  valid_from: 'صالح من',
  valid_until: 'صالح حتى',
  business_type: 'نوع النشاط',
  tier_id: 'مستوى الأسعار',
  city: 'المدينة',
  address: 'العنوان',
  status: 'الحالة',
  currency: 'العملة',
  subtotal: 'قيمة المنتجات',
  discount_total: 'قيمة الخصم',
  shipping_total: 'رسوم التوصيل',
  total: 'الإجمالي',
  coupon_code: 'كود الخصم',
  payment_method: 'وسيلة الدفع',
  order_id: 'رقم الطلب',
  amount: 'المبلغ',
  method: 'وسيلة الدفع',
  reviewed_at: 'تاريخ مراجعة الدفع',
  created_at: 'تاريخ الإنشاء',
  updated_at: 'تاريخ آخر تحديث',
  sku: 'رمز المنتج',
  sku_snapshot: 'رمز المنتج',
  name: 'الاسم',
  name_snapshot: 'اسم المنتج',
  brand: 'العلامة التجارية',
  active: 'حالة النشر',
  min_order_qty: 'الحد الأدنى للطلب',
  slug: 'الرابط المختصر',
  warehouse_id: 'المخزن',
  product_id: 'المنتج',
  quantity: 'الكمية',
  branch_id: 'الفرع',
  code: 'الكود',
  phone: 'رقم الهاتف',
  role: 'الدور الوظيفي',
  email: 'البريد الإلكتروني',
  full_name: 'الاسم الكامل',
  note: 'ملاحظة',
  notes: 'ملاحظات الطلب',
};

const businessTypeLabels: Record<string, string> = {
  wholesale: 'تاجر جملة',
  wholesale_wholesaler: 'مورد جملة',
  distributor: 'موزّع',
  shop: 'محل تجاري',
};

const roleLabels: Record<string, string> = {
  super_admin: 'مدير النظام الأعلى',
  owner: 'مالك النظام',
  admin: 'مدير',
  sales: 'المبيعات',
  warehouse: 'المخازن',
  finance: 'المالية',
  support: 'خدمة العملاء',
  customer: 'عميل',
};

export function adminFieldLabel(field: string) {
  return fieldLabels[field] ?? 'بيانات إضافية';
}

export function adminFieldValue(field: string, value: unknown) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'نشط' : 'غير نشط';
  if (field === 'business_type' && typeof value === 'string') return businessTypeLabels[value] ?? 'نوع نشاط آخر';
  if (field === 'role' && typeof value === 'string') return roleLabels[value] ?? 'دور آخر';
  if (field === 'status' && typeof value === 'string') {
    return orderStatusLabels[value] ?? paymentStatusLabels[value] ?? (value === 'active' ? 'نشط' : value === 'inactive' ? 'غير نشط' : 'قيد المتابعة');
  }
  if (field === 'payment_status' && typeof value === 'string') {
    const invoiceStatuses: Record<string, string> = { paid: 'مدفوعة', partial: 'مدفوعة جزئيًا', unpaid: 'غير مدفوعة' };
    return invoiceStatuses[value] ?? paymentStatusLabels[value] ?? 'غير محددة';
  }
  if ((field === 'method' || field === 'payment_method') && typeof value === 'string') return paymentMethodLabels[value] ?? 'وسيلة دفع أخرى';
  if (field === 'currency' && value === 'EGP') return 'الجنيه المصري';
  if (field === 'tier_id' && value) return 'مستوى أسعار محدد';
  if (field.endsWith('_at') && typeof value === 'string') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toLocaleString('ar-EG');
  }
  return String(value);
}
