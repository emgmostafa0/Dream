'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CartItem, clearCartItems, readCartItems } from '@/components/cart';
import { formatMoney } from '@/lib/supabase/data';
import { getWholesaleOrderQuote, submitWholesaleOrder, validateCheckoutDiscount, WholesaleQuoteLine } from './actions';
import { uploadOrderPaymentProof } from './payment-proof-actions';
import { checkoutNotesKey, getCheckoutQuoteSignature, reviewedQuoteKey } from './checkout-state';
const requestKey = 'dream-wholesale-order-request-v1';

type ProfileKey = 'business_name' | 'business_type' | 'address' | 'city' | 'phone';
type CheckoutProfile = { business_name: string; business_type: string; tax_number: string; address: string; city: string; phone: string; full_name: string };
export type CheckoutPaymentSettings = { instapay_account: string | null; vodafone_cash_number: string | null; office_phone: string | null; delivery_fee: number; cash_on_delivery_enabled: boolean };
const businessTypeLabels: Record<string, string> = { wholesale: 'تاجر جملة', wholesale_wholesaler: 'تاجر جملة جملة', distributor: 'موزع', shop: 'محل تجاري' };

function getIdempotencyKey(items: CartItem[], notes: string) {
  const signature = JSON.stringify({
    items: items.map((item) => ({ product_id: item.id, quantity: item.quantity })).sort((a, b) => a.product_id.localeCompare(b.product_id)),
    notes: notes.trim(),
  });
  try {
    const stored = JSON.parse(window.localStorage.getItem(requestKey) ?? 'null') as { signature?: string; key?: string } | null;
    if (stored?.signature === signature && stored.key) return stored.key;
  } catch { /* Replace malformed local state with a new request key. */ }
  const key = crypto.randomUUID();
  window.localStorage.setItem(requestKey, JSON.stringify({ signature, key }));
  return key;
}

export function CheckoutPaymentForm({ profile, missing, settings }: { profile: CheckoutProfile; missing: ProfileKey[]; settings: CheckoutPaymentSettings }) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [lines, setLines] = useState<WholesaleQuoteLine[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [reviewChanged, setReviewChanged] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'instapay' | 'vodafone_cash' | 'cash_on_delivery'>(settings.cash_on_delivery_enabled ? 'cash_on_delivery' : settings.instapay_account ? 'instapay' : 'vodafone_cash');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState('');
  const [createdOrderId, setCreatedOrderId] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const cart = readCartItems();
      setItems(cart);
      const currentNotes = window.localStorage.getItem(checkoutNotesKey) ?? '';
      setNotes(currentNotes);
      if (!cart.length) { setLoading(false); return; }
      void getWholesaleOrderQuote({ items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })) }).then((result) => {
        if (!active) return;
        if (!result.ok || !result.lines) setError(result.message ?? 'تعذر قراءة السعر الحالي.');
        else {
          setLines(result.lines);
          const reviewedSignature = window.localStorage.getItem(reviewedQuoteKey);
          setReviewChanged(!reviewedSignature || reviewedSignature !== getCheckoutQuoteSignature(cart, result.lines, currentNotes));
        }
        setLoading(false);
      }).catch(() => {
        if (!active) return;
        setError('تعذر الاتصال للحصول على الأسعار الحالية. أعد المحاولة.');
        setLoading(false);
      });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  const linesByProduct = useMemo(() => new Map(lines.map((line) => [line.product_id, line])), [lines]);
  const quoteReady = items.length > 0 && items.every((item) => {
    const line = linesByProduct.get(item.id);
    return line?.unit_price !== null && line?.unit_price !== undefined && item.quantity >= (line.minimum_quantity ?? 1);
  }) && lines.length === new Set(items.map((item) => item.id)).size;
  const total = lines.reduce((sum, line) => sum + (line.line_total ?? 0), 0);
  const shippingFee = Number(settings.delivery_fee ?? 0);
  const amountDue = Math.max(0, total - couponDiscount + shippingFee);

  async function verifyCoupon() {
    setCouponMessage(''); setAppliedCoupon(''); setCouponDiscount(0);
    if (!couponCode.trim()) { setCouponMessage('أدخل كود الخصم أولًا.'); return; }
    try {
      const result = await validateCheckoutDiscount({ code: couponCode.trim(), subtotal: total });
      setCouponMessage(result.message);
      if (result.valid) { setAppliedCoupon(couponCode.trim().toUpperCase()); setCouponDiscount(result.discountAmount); }
    } catch { setCouponMessage('تعذر التحقق من الكود. أعد المحاولة.'); }
  }

  function finishOrder(orderId: string) {
    clearCartItems();
    window.localStorage.removeItem(checkoutNotesKey);
    window.localStorage.removeItem(reviewedQuoteKey);
    window.localStorage.removeItem(requestKey);
    router.push(`/account/orders/${orderId}?created=1`);
    router.refresh();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uploadingProof || (!createdOrderId && (!quoteReady || reviewChanged || !items.length))) return;
    setBusy(true); setError(''); setSuccessMessage('');
    const data = new FormData(event.currentTarget);
    const proof = data.get('payment_proof');
    if (createdOrderId) { setError('الطلب محفوظ. استخدم زر رفع الإيصال لإكمال إثبات التحويل.'); setBusy(false); return; }
    if (paymentMethod !== 'cash_on_delivery' && !(proof instanceof File)) {
      setError('ارفع صورة إيصال التحويل لإرسال الطلب بهذه الوسيلة.'); setBusy(false); return;
    }
    const profileFields: Partial<Record<ProfileKey, string>> = {};
    for (const field of missing) profileFields[field] = String(data.get(field) ?? '').trim();
    const idem = getIdempotencyKey(items, notes);
    let result;
    try {
      result = await submitWholesaleOrder({
        items: items.map((item) => ({ product_id: item.id, quantity: item.quantity })),
        notes,
        idempotencyKey: idem,
        paymentMethod,
        couponCode: appliedCoupon || undefined,
        profile: profileFields,
        expectedQuote: lines.map(({ product_id, quantity, minimum_quantity, unit_price }) => ({ product_id, quantity, minimum_quantity, unit_price })),
      });
    } catch {
      setError('تعذر الاتصال بالخادم. بقيت السلة محفوظة؛ أعد المحاولة بأمان.');
      setBusy(false);
      return;
    }
    if (!result.ok || !result.orderId) { setError(result.message); setBusy(false); return; }
    if (paymentMethod === 'cash_on_delivery') { finishOrder(result.orderId); return; }
    if (!(proof instanceof File)) { setError('تم إنشاء الطلب. اختر صورة الإيصال لإكمال إرسال إثبات التحويل.'); setBusy(false); return; }
    setBusy(false);
    setCreatedOrderId(result.orderId);
    await uploadProof(result.orderId, proof);
  }

  async function uploadProof(orderId: string, proof: File) {
    if (uploadingProof) return;
    setUploadingProof(true); setError('');
    try {
      const uploaded = await uploadOrderPaymentProof(orderId, proof);
      if (!uploaded.ok) { setError(`تم حفظ الطلب، لكن ${uploaded.message}`); return; }
      finishOrder(orderId);
    } catch { setError('تم حفظ الطلب، لكن تعذر رفع الإيصال. أعد المحاولة لإكماله.'); }
    finally { setUploadingProof(false); }
  }

  async function retryProofUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('payment_proof');
    if (!(file instanceof File) || !file.size) { setError('اختر صورة الإيصال أولًا.'); return; }
    if (!createdOrderId) return;
    await uploadProof(createdOrderId, file);
  }

  if (!loading && !items.length) return <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><p className="font-medium">السلة فارغة</p><Link href="/products" className="mt-3 inline-flex text-sm text-[#8b7010] underline">العودة إلى المنتجات</Link></div>;

  return <div className="grid gap-5">
    {loading && <p role="status" className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">جارٍ تحديث ملخص الطلب والأسعار…</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error} <Link href="/checkout" className="underline">العودة لمراجعة الطلب</Link></p>}
    {reviewChanged && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">تغيرت السلة أو الأسعار منذ المراجعة. ارجع لمراجعة الطلب وتأكيد الملخص المحدّث قبل الإرسال. <Link href="/checkout" className="underline">مراجعة الطلب</Link></p>}
    {items.length > 0 && <>
      <section className="rounded-2xl border border-stone-200 bg-white p-5"><h2 className="font-semibold">بيانات التاجر المحفوظة</h2><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">{[
        ['اسم النشاط التجاري', profile.business_name], ['نوع النشاط', businessTypeLabels[profile.business_type] ?? profile.business_type], ['اسم المسؤول', profile.full_name], ['رقم التواصل', profile.phone], ['العنوان', profile.address], ['المدينة', profile.city],
      ].map(([label, value]) => <div key={label}><dt className="text-xs text-stone-500">{label}</dt><dd className="mt-1">{value || 'يحتاج إلى استكمال'}</dd></div>)}</dl>{profile.tax_number && <p className="mt-3 text-xs text-stone-500">الرقم الضريبي المسجل: {profile.tax_number}</p>}</section>

      <form onSubmit={createdOrderId ? retryProofUpload : submit} className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-5">
        <div><h2 className="font-semibold">استكمال الحقول الناقصة</h2><p className="mt-1 text-xs leading-6 text-stone-500">تُحفظ التعديلات في حساب التاجر وتُستخدم تلقائيًا للطلبات القادمة.</p></div>
        {!missing.length && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">بيانات الحساب المطلوبة مكتملة. لن نطلب إدخالها مرة أخرى.</p>}
        {missing.includes('business_name') && <label className="grid gap-2 text-sm">اسم النشاط التجاري<input name="business_name" required minLength={2} maxLength={160} defaultValue={profile.business_name} autoComplete="organization" className="rounded-xl border border-stone-200 px-3 py-3" /></label>}
        {missing.includes('business_type') && <label className="grid gap-2 text-sm">نوع النشاط التجاري<select name="business_type" required defaultValue="" className="rounded-xl border border-stone-200 px-3 py-3"><option value="" disabled>اختر نوع النشاط</option><option value="wholesale">تاجر جملة</option><option value="wholesale_wholesaler">تاجر جملة جملة</option><option value="distributor">موزع</option><option value="shop">محل تجاري</option></select></label>}
        {missing.includes('phone') && <label className="grid gap-2 text-sm">رقم التواصل<input name="phone" required minLength={7} maxLength={24} pattern="[+0-9][0-9+() -]{6,23}" type="tel" autoComplete="tel" defaultValue={profile.phone} className="rounded-xl border border-stone-200 px-3 py-3" /></label>}
        {missing.includes('address') && <label className="grid gap-2 text-sm">عنوان التسليم<input name="address" required minLength={5} maxLength={300} autoComplete="street-address" defaultValue={profile.address} className="rounded-xl border border-stone-200 px-3 py-3" /></label>}
        {missing.includes('city') && <label className="grid gap-2 text-sm">المدينة والمحافظة<input name="city" required minLength={2} maxLength={100} autoComplete="address-level2" defaultValue={profile.city} className="rounded-xl border border-stone-200 px-3 py-3" /></label>}
        <section className="grid gap-3 rounded-xl border border-stone-200 p-4">
          <h2 className="font-semibold">طريقة الدفع</h2>
          {settings.instapay_account && <label className="flex items-center gap-3 rounded-xl border p-3 text-sm"><input type="radio" name="payment_method" checked={paymentMethod === 'instapay'} disabled={Boolean(createdOrderId)} onChange={() => setPaymentMethod('instapay')} /><span>تحويل إنستا باي</span></label>}
          {settings.vodafone_cash_number && <label className="flex items-center gap-3 rounded-xl border p-3 text-sm"><input type="radio" name="payment_method" checked={paymentMethod === 'vodafone_cash'} disabled={Boolean(createdOrderId)} onChange={() => setPaymentMethod('vodafone_cash')} /><span>تحويل فودافون كاش</span></label>}
          {settings.cash_on_delivery_enabled && <label className="flex items-center gap-3 rounded-xl border p-3 text-sm"><input type="radio" name="payment_method" checked={paymentMethod === 'cash_on_delivery'} disabled={Boolean(createdOrderId)} onChange={() => setPaymentMethod('cash_on_delivery')} /><span>الدفع عند الاستلام</span></label>}
          {paymentMethod === 'instapay' && settings.instapay_account && <div className="rounded-xl bg-stone-50 p-4 text-sm"><p>حوّل المبلغ إلى حساب المكتب عبر إنستا باي:</p><strong dir="ltr" className="mt-2 block select-all text-lg">{settings.instapay_account}</strong>{settings.office_phone && <p className="mt-2 text-xs text-stone-600">للاستفسار: <span dir="ltr">{settings.office_phone}</span></p>}</div>}
          {paymentMethod === 'vodafone_cash' && settings.vodafone_cash_number && <div className="rounded-xl bg-stone-50 p-4 text-sm"><p>حوّل المبلغ إلى رقم المكتب عبر فودافون كاش:</p><strong dir="ltr" className="mt-2 block select-all text-lg">{settings.vodafone_cash_number}</strong>{settings.office_phone && <p className="mt-2 text-xs text-stone-600">للاستفسار: <span dir="ltr">{settings.office_phone}</span></p>}</div>}
          {paymentMethod === 'cash_on_delivery' && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">تدفع قيمة الطلب ورسوم التوصيل عند استلام الشحنة.</p>}
          {!settings.instapay_account && !settings.vodafone_cash_number && !settings.cash_on_delivery_enabled && <p className="text-sm text-rose-700">لم تُفعّل الإدارة أي وسيلة دفع بعد.</p>}
          {paymentMethod !== 'cash_on_delivery' && <label className="grid gap-2 text-sm">صورة إيصال التحويل<input key={createdOrderId || paymentMethod} required type="file" name="payment_proof" accept="image/jpeg,image/png,image/webp" className="rounded-xl border border-stone-200 p-3"/><span className="text-xs text-stone-500">ارفع صورة واضحة بصيغة صورة شائعة، وبحجم لا يتجاوز ٥ ميجابايت.</span></label>}
        </section>
        <section className="grid gap-3 rounded-xl border border-stone-200 p-4"><h2 className="font-semibold">كود الخصم</h2><div className="flex flex-wrap gap-2"><input value={couponCode} onChange={(event) => { setCouponCode(event.target.value.toUpperCase()); setAppliedCoupon(''); setCouponDiscount(0); setCouponMessage(''); }} disabled={Boolean(createdOrderId)} maxLength={32} className="min-w-48 flex-1 rounded-xl border border-stone-200 px-3 py-3" placeholder="أدخل الكود"/><button type="button" disabled={loading || !quoteReady || Boolean(createdOrderId)} onClick={verifyCoupon} className="rounded-xl border px-5 py-3 text-sm">تحقق من الكود</button></div>{couponMessage && <p role="status" className={`text-sm ${appliedCoupon ? 'text-emerald-700' : 'text-rose-700'}`}>{couponMessage}</p>}</section>
        <div className="grid gap-2 rounded-xl bg-stone-50 p-4 text-sm"><div className="flex justify-between"><span>الإجمالي قبل الخصم</span><strong>{quoteReady ? formatMoney(total) : '—'}</strong></div><div className="flex justify-between"><span>الخصم {appliedCoupon && `(${appliedCoupon})`}</span><strong>− {formatMoney(couponDiscount)}</strong></div><div className="flex justify-between"><span>رسوم التوصيل</span><strong>{formatMoney(shippingFee)}</strong></div><div className="flex justify-between border-t border-stone-200 pt-2 text-base"><span>المبلغ المطلوب</span><strong>{quoteReady ? formatMoney(amountDue) : '—'}</strong></div><p className="text-xs leading-5 text-stone-500">يعاد احتساب السعر والخصم ورسوم التوصيل عند إرسال الطلب.</p></div>
        {successMessage && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{successMessage}</p>}
        <div className="flex flex-wrap justify-between gap-3"><Link href="/checkout" className="rounded-full border border-stone-300 px-5 py-3 text-sm">العودة للمراجعة</Link><button disabled={busy || uploadingProof || loading || (!createdOrderId && (!quoteReady || reviewChanged || (!settings.cash_on_delivery_enabled && !settings.instapay_account && !settings.vodafone_cash_number)))} className="rounded-full bg-[#e8c638] px-6 py-3 text-sm font-semibold disabled:cursor-wait disabled:opacity-50">{busy || uploadingProof ? 'جارٍ حفظ الطلب وبيانات الدفع…' : createdOrderId ? 'إعادة رفع الإيصال' : paymentMethod === 'cash_on_delivery' ? 'تأكيد الطلب والدفع عند الاستلام' : 'إرسال الطلب وإثبات التحويل'}</button></div>
      </form>
    </>}
  </div>;
}
