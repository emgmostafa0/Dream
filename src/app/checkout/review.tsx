'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CartItem, readCartItems } from '@/components/cart';
import { formatMoney } from '@/lib/supabase/data';
import { getWholesaleOrderQuote, WholesaleQuoteLine } from './actions';
import { checkoutNotesKey, getCheckoutQuoteSignature, reviewedQuoteKey } from './checkout-state';

export function CheckoutReview() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [lines, setLines] = useState<WholesaleQuoteLine[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const cart = readCartItems();
      setItems(cart);
      setNotes(window.localStorage.getItem(checkoutNotesKey) ?? '');
      if (!cart.length) { setLoading(false); return; }
      void getWholesaleOrderQuote({ items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })) }).then((result) => {
        if (!active) return;
        if (!result.ok || !result.lines) setError(result.message ?? 'تعذر حساب سعر الطلب.');
        else {
          setLines(result.lines);
          window.localStorage.setItem(reviewedQuoteKey, getCheckoutQuoteSignature(cart, result.lines, window.localStorage.getItem(checkoutNotesKey) ?? ''));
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
  const quoteTotal = lines.reduce((sum, line) => sum + (line.line_total ?? 0), 0);
  const quoteReady = items.length > 0 && items.every((item) => {
    const line = linesByProduct.get(item.id);
    return line?.unit_price !== null && line?.unit_price !== undefined && item.quantity >= (line.minimum_quantity ?? 1);
  }) && lines.length === new Set(items.map((item) => item.id)).size;

  if (!items.length && !loading) return <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center"><p className="font-medium">السلة فارغة</p><Link href="/products" className="mt-3 inline-flex text-sm text-[#8b7010] underline">العودة إلى المنتجات</Link></div>;

  return <div className="grid gap-5">
    {loading && <p role="status" className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">جارٍ جلب الأسعار الحالية…</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {items.length > 0 && <>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">الكمية</th><th className="px-4 py-3">سعر الوحدة</th><th className="px-4 py-3">الإجمالي</th></tr></thead><tbody>{items.map((item) => {
        const quote = linesByProduct.get(item.id);
        const belowMinimum = quote && item.quantity < quote.minimum_quantity;
        return <tr key={item.id} className="border-t border-stone-100"><td className="px-4 py-3"><span className="font-medium">{quote?.name ?? item.name}</span><span className="mt-1 block text-xs text-stone-500" dir="ltr">{quote?.sku ?? item.sku}</span>{belowMinimum && <span className="mt-1 block text-xs text-rose-700">الحد الأدنى لهذا المنتج {quote.minimum_quantity}</span>}</td><td className="px-4 py-3">{item.quantity}</td><td className="px-4 py-3">{quote?.unit_price == null ? 'لا يوجد سعر صالح' : formatMoney(quote.unit_price)}</td><td className="px-4 py-3">{quote?.line_total == null ? '—' : formatMoney(quote.line_total)}</td></tr>;
      })}</tbody><tfoot><tr className="border-t border-stone-200 font-semibold"><td colSpan={3} className="px-4 py-4">الإجمالي التقديري بالجنيه المصري</td><td className="px-4 py-4">{quoteReady ? formatMoney(quoteTotal) : '—'}</td></tr></tfoot></table></div>

      <label className="grid gap-2 text-sm">ملاحظات هذا الطلب<textarea value={notes} onChange={(event) => { setNotes(event.target.value); window.localStorage.setItem(checkoutNotesKey, event.target.value); if (quoteReady) window.localStorage.setItem(reviewedQuoteKey, getCheckoutQuoteSignature(items, lines, event.target.value)); }} maxLength={2000} className="min-h-24 rounded-xl border border-stone-200 bg-white px-3 py-3" placeholder="تعليمات تخص هذا الطلب فقط (اختياري)" /></label>
      <p className="rounded-xl bg-amber-50 p-4 text-xs leading-6 text-amber-900">هذا هو سعر المنتج الظاهر في الكتالوج. نعيد التحقق من السعر والحد الأدنى عند تسجيل الطلب، ولن يُرسل الطلب إذا تغير أي منهما منذ هذه المراجعة.</p>
      <div className="flex flex-wrap justify-between gap-3"><Link href="/cart" className="rounded-full border border-stone-300 bg-white px-5 py-3 text-sm">العودة لتعديل المنتجات</Link><Link aria-disabled={!quoteReady || loading || Boolean(error)} href={quoteReady && !loading && !error ? '/checkout/payment' : '/checkout'} className={`rounded-full px-6 py-3 text-sm font-semibold ${quoteReady && !loading && !error ? 'bg-[#e8c638] text-stone-900' : 'pointer-events-none bg-stone-200 text-stone-500'}`}>متابعة إلى بيانات الطلب والدفع</Link></div>
    </>}
  </div>;
}
