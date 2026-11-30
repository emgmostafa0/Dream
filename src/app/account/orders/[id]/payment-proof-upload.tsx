'use client';

import { useState } from 'react';
import { uploadOrderPaymentProof } from '@/app/checkout/payment-proof-actions';

export function PaymentProofUpload({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const file = new FormData(event.currentTarget).get('payment_proof');
    if (!(file instanceof File)) { setMessage('اختر صورة الإيصال أولًا.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await uploadOrderPaymentProof(orderId, file);
      setMessage(result.message);
      setDone(result.ok);
    } catch { setMessage('تعذر رفع الإيصال. تحقق من الاتصال ثم أعد المحاولة.'); }
    setBusy(false);
  }

  return <form onSubmit={submit} className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
    <p className="text-sm text-amber-900">ارفع صورة التحويل لإرسالها إلى الإدارة. سيبقى الدفع بانتظار المراجعة حتى تأكيده.</p>
    <input required type="file" name="payment_proof" accept="image/jpeg,image/png,image/webp" disabled={done || busy} className="rounded-xl border border-amber-200 bg-white p-3 text-sm" />
    <button disabled={done || busy} className="justify-self-start rounded-full bg-[#e8c638] px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{busy ? 'جارٍ رفع الإيصال…' : done ? 'تم إرسال الإيصال' : 'رفع الإيصال'}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
