'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
import { formatMoney } from '@/lib/supabase/data';
import { getWholesaleOrderQuote, WholesaleQuoteLine } from '@/app/checkout/actions';

export type CartItem = { id: string; name: string; sku: string; quantity: number; minOrder: number };
const cartKey = 'dream-wholesale-cart-v1';

function readCart(): CartItem[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(cartKey) || '[]');
    return Array.isArray(value) ? value.filter((item): item is CartItem => item && typeof item.id === 'string' && typeof item.name === 'string' && Number.isInteger(item.quantity) && item.quantity > 0) : [];
  } catch { return []; }
}

export function readCartItems() { return readCart(); }
export function clearCartItems() {
  window.localStorage.removeItem(cartKey);
  window.dispatchEvent(new Event('dream-cart-updated'));
}

export function AddToCartButton({ product }: { product: Omit<CartItem, 'quantity'> }) {
  const [added, setAdded] = useState(false);
  function add() {
    const cart = readCart();
    const current = cart.find((item) => item.id === product.id);
    const updated = current ? cart.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + product.minOrder } : item) : [...cart, { ...product, quantity: product.minOrder }];
    window.localStorage.setItem(cartKey, JSON.stringify(updated));
    window.dispatchEvent(new Event('dream-cart-updated'));
    setAdded(true); window.setTimeout(() => setAdded(false), 1600);
  }
  return <button type="button" onClick={add} className="mt-3 rounded-full bg-[#e8c638] px-4 py-2 text-xs font-semibold">{added ? 'أضيف إلى السلة' : 'أضف للسلة'}</button>;
}

export function CartHeaderLink() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(readCart().reduce((sum, item) => sum + item.quantity, 0));
    update(); window.addEventListener('dream-cart-updated', update); window.addEventListener('storage', update);
    return () => { window.removeEventListener('dream-cart-updated', update); window.removeEventListener('storage', update); };
  }, []);
  return <Link href="/cart" aria-label={`سلة المشتريات، ${count} قطعة`} className="relative rounded-full p-2 text-stone-700 hover:bg-stone-100"><ShoppingCart className="h-5 w-5"/>{count > 0 && <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e8c638] px-1 text-[10px] font-bold text-stone-900">{count > 99 ? '99+' : count}</span>}</Link>;
}

export function CartView({ checkoutHref = false }: { checkoutHref?: boolean }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [quotes, setQuotes] = useState<WholesaleQuoteLine[]>([]);
  const [quoteMessage, setQuoteMessage] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  useEffect(() => {
    let request = 0;
    const update = () => {
      const cart = readCart();
      setItems(cart);
      const currentRequest = ++request;
      if (!cart.length) { setQuotes([]); setQuoteMessage(''); setQuoteLoading(false); return; }
      setQuoteLoading(true);
      void getWholesaleOrderQuote({ items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })) }).then((result) => {
        if (currentRequest !== request) return;
        if (result.ok && result.lines) { setQuotes(result.lines); setQuoteMessage(''); }
        else { setQuotes([]); setQuoteMessage(result.message ?? 'سجل الدخول بحساب تاجر لعرض الأسعار.'); }
        setQuoteLoading(false);
      }).catch(() => {
        if (currentRequest !== request) return;
        setQuotes([]);
        setQuoteMessage('تعذر الاتصال للحصول على الأسعار الحالية. أعد المحاولة.');
        setQuoteLoading(false);
      });
    };
    update(); window.addEventListener('dream-cart-updated', update); window.addEventListener('storage', update);
    return () => { window.removeEventListener('dream-cart-updated', update); window.removeEventListener('storage', update); };
  }, []);
  function save(updated: CartItem[]) { setItems(updated); window.localStorage.setItem(cartKey, JSON.stringify(updated)); window.dispatchEvent(new Event('dream-cart-updated')); }
  const quoteByProduct = new Map(quotes.map((quote) => [quote.product_id, quote]));
  const total = quotes.reduce((sum, quote) => sum + (quote.line_total ?? 0), 0);
  const validQuote = items.length > 0 && items.every((item) => {
    const quote = quoteByProduct.get(item.id);
    return quote?.unit_price != null && item.quantity >= quote.minimum_quantity;
  }) && quotes.length === new Set(items.map((item) => item.id)).size;
  return <div className="grid gap-4">{items.length ? <>{items.map((item) => {
    const quote = quoteByProduct.get(item.id);
    return <div key={item.id} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div><p className="font-medium">{quote?.name ?? item.name}</p><p className="mt-1 text-xs text-stone-500">SKU · {quote?.sku ?? item.sku} · أقل كمية {quote?.minimum_quantity ?? item.minOrder}</p>{quote && item.quantity < quote.minimum_quantity && <p className="mt-1 text-xs text-rose-700">الكمية أقل من الحد الأدنى للطلب.</p>}<p className="mt-2 text-sm">سعر الوحدة: {quote?.unit_price == null ? '—' : formatMoney(quote.unit_price)} · الإجمالي: {quote?.line_total == null ? '—' : formatMoney(quote.line_total)}</p>{!quoteLoading && quote?.unit_price == null && <p className="mt-1 text-xs text-rose-700">لا يوجد سعر منشور لهذا المنتج؛ يلزم إدخال سعر المنتج قبل إكمال الطلب.</p>}</div>
      <div className="flex items-center gap-2"><button aria-label="تقليل الكمية" onClick={() => save(items.map((row) => row.id === item.id ? { ...row, quantity: Math.max(row.minOrder, row.quantity - row.minOrder) } : row))} className="rounded-lg border px-3 py-2">−</button><span className="min-w-8 text-center">{item.quantity}</span><button aria-label="زيادة الكمية" onClick={() => save(items.map((row) => row.id === item.id ? { ...row, quantity: row.quantity + row.minOrder } : row))} className="rounded-lg border px-3 py-2">+</button><button onClick={() => save(items.filter((row) => row.id !== item.id))} className="mr-2 text-xs text-rose-700">إزالة</button></div>
    </div>;
  })}<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 text-sm"><span>الإجمالي التقديري</span><strong>{validQuote ? `${formatMoney(total)} EGP` : 'يتطلب سعرًا صالحًا لكل المنتجات'}</strong></div>{quoteLoading && <p role="status" className="text-xs text-stone-500">جارٍ تحديث الأسعار…</p>}{quoteMessage && <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{quoteMessage}</p>}</> : <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">السلة فارغة. أضف المنتجات من الكتالوج.</div>}{items.length > 0 && <Link aria-disabled={quoteLoading || !validQuote} tabIndex={quoteLoading || !validQuote ? -1 : undefined} href={checkoutHref ? '/checkout' : '/products'} className={`justify-self-start rounded-full px-5 py-3 text-sm text-white ${quoteLoading || !validQuote ? 'pointer-events-none bg-stone-400' : 'bg-[#17160f]'}`}>{checkoutHref ? 'متابعة لمراجعة الطلب' : 'العودة للكتالوج'}</Link>}</div>;
}
