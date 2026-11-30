const actionLabels: Record<string, string> = {
  create_branch: 'تمت إضافة فرع',
  update_branch: 'تم تعديل بيانات الفرع',
  invite_employee: 'تم إرسال دعوة موظف',
  change_employee_role: 'تم تعديل الدور الوظيفي',
  disable_employee: 'تم تعطيل الموظف',
  enable_employee: 'تم تفعيل الموظف',
  update_employee_assignment: 'تم تعديل تعيين الموظف',
  create_product: 'تمت إضافة منتج',
  update_product: 'تم تعديل المنتج',
  delete_product: 'تم حذف المنتج',
  create_category: 'تمت إضافة قسم',
  update_category: 'تم تعديل القسم',
  create_order: 'تم إنشاء طلب',
  approve_payment: 'تمت الموافقة على الدفع',
  reject_payment: 'تم رفض عملية الدفع',
  update_stock: 'تم تحديث المخزون',
  adjust_inventory: 'تمت تسوية المخزون',
};

const fieldLabels: Record<string, string> = {
  code: 'الكود', email: 'البريد الإلكتروني', role: 'الدور الوظيفي', from: 'القيمة السابقة', to: 'القيمة الجديدة',
  previous_role: 'الدور السابق', restored_role: 'الدور المستعاد', branch_id: 'معرّف الفرع', warehouse_id: 'معرّف المخزن',
  job_title: 'المسمى الوظيفي', product_id: 'معرّف المنتج', category_id: 'معرّف القسم', order_id: 'معرّف الطلب',
};
const roleLabels: Record<string, string> = { owner: 'مالك النظام', admin: 'مدير الإدارة', sales: 'المبيعات', warehouse: 'المخازن', finance: 'المحاسبة', support: 'خدمة العملاء', customer: 'عميل' };

export function auditActionLabel(action: string) {
  return actionLabels[action] ?? `حدث إداري (${action.replaceAll('_', ' ')})`;
}

export function auditDetailsLabel(details: Record<string, unknown> | null) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return 'لا توجد تفاصيل إضافية.';
  const values = Object.entries(details).map(([key, value]) => {
    const label = fieldLabels[key] ?? key.replaceAll('_', ' ');
    const display = key.includes('role') && typeof value === 'string' ? roleLabels[value] ?? value : value == null ? 'غير محدد' : String(value);
    return `${label}: ${display}`;
  });
  return values.length ? values.join(' · ') : 'لا توجد تفاصيل إضافية.';
}
