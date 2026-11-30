'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteProduct } from '@/app/admin/actions';

export function ProductDeleteButton({ productId, compact = false }: { productId: string; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function remove() {
    if (busy || !window.confirm('سيُحذف المنتج نهائيًا إذا لم يكن مرتبطًا بطلب أو فاتورة أو مخزون. هل تريد المتابعة؟')) return;
    setBusy(true);
    try {
      const result = await deleteProduct(productId);
      setMessage(result.message);
      if (result.ok) router.push('/admin/products');
    } catch {
      setMessage('تعذر الاتصال بالخادم. لم يتم تأكيد حذف المنتج.');
    } finally {
      setBusy(false);
    }
  }

  return <section className={compact ? 'flex flex-wrap items-center gap-2' : 'mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5'}>
    {!compact && <p className="flex-1 text-sm text-rose-900">حذف المنتج متاح عندما لا توجد له حركات أو مستندات تاريخية.</p>}
    <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-full border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-800 disabled:opacity-50">{busy ? 'جارٍ الحذف…' : compact ? 'حذف' : 'حذف المنتج'}</button>
    {message && <p role="status" className={compact ? 'basis-full text-xs text-rose-800' : 'basis-full text-sm text-rose-800'}>{message}</p>}
  </section>;
}
