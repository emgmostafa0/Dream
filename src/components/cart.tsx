'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart } from 'lucide-react';

export type CartItem = { id: string; name: string; sku: string; quantity: number; minOrder: number };
const cartKey = 'dream-wholesale-cart-v1';

function readCart(): CartItem[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(cartKey) || '[]');
    return Array.isArray(value) ? value.filter((item): item is CartItem => item && typeof item.id === 'string' && typeof item.name === 'string' && Number.isInteger(item.quantity) && item.quantity > 0) : [];
  } catch { return []; }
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
  useEffect(() => {
    const update = () => setItems(readCart());
    update(); window.addEventListener('dream-cart-updated', update); window.addEventListener('storage', update);
    return () => { window.removeEventListener('dream-cart-updated', update); window.removeEventListener('storage', update); };
  }, []);
  function save(updated: CartItem[]) { setItems(updated); window.localStorage.setItem(cartKey, JSON.stringify(updated)); window.dispatchEvent(new Event('dream-cart-updated')); }
  return <div className="grid gap-4">{items.length ? items.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4"><div><p className="font-medium">{item.name}</p><p className="mt-1 text-xs text-stone-500">SKU · {item.sku} · أقل كمية {item.minOrder}</p></div><div className="flex items-center gap-2"><button aria-label="تقليل الكمية" onClick={() => save(items.map((row) => row.id === item.id ? { ...row, quantity: Math.max(row.minOrder, row.quantity - row.minOrder) } : row))} className="rounded-lg border px-3 py-2">−</button><span className="min-w-8 text-center">{item.quantity}</span><button aria-label="زيادة الكمية" onClick={() => save(items.map((row) => row.id === item.id ? { ...row, quantity: row.quantity + row.minOrder } : row))} className="rounded-lg border px-3 py-2">+</button><button onClick={() => save(items.filter((row) => row.id !== item.id))} className="mr-2 text-xs text-rose-700">إزالة</button></div></div>) : <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">السلة فارغة. أضف المنتجات من الكتالوج.</div>}{items.length > 0 && <Link href={checkoutHref ? '/checkout' : '/products'} className="justify-self-start rounded-full bg-[#17160f] px-5 py-3 text-sm text-white">{checkoutHref ? 'متابعة لإتمام الطلب' : 'العودة للكتالوج'}</Link>}</div>;
}

export function CheckoutCart({ submit }: { submit: (items: CartItem[], notes: string, key: string) => Promise<{ ok: boolean; orderId?: string; message: string }> }) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const idempotencyKey = useRef<string | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => setItems(readCart()), 0); return () => window.clearTimeout(timer); }, []);
  async function placeOrder() {
    if (!items.length || busy) return;
    setBusy(true); setMessage('');
    idempotencyKey.current ??= crypto.randomUUID();
    const result = await submit(items, notes, idempotencyKey.current);
    if (result.ok && result.orderId) {
      window.localStorage.removeItem(cartKey); window.dispatchEvent(new Event('dream-cart-updated'));
      router.push(`/account/orders/${result.orderId}`); return;
    }
    setMessage(result.message); setBusy(false);
  }
  return <div className="grid gap-5">{items.length ? <><div className="grid gap-3">{items.map((item) => <div key={item.id} className="rounded-xl border border-stone-200 bg-white p-4 text-sm">{item.name} · {item.quantity} وحدة <span className="text-stone-500">(الكمية الدنيا {item.minOrder})</span></div>)}</div><label className="grid gap-2 text-sm">ملاحظات الطلب<textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className="rounded-xl border border-stone-200 bg-white px-3 py-3" /></label><p className="rounded-xl bg-amber-50 p-4 text-xs leading-6 text-amber-900">يحسب Supabase السعر والإجمالي من قائمة الأسعار الحالية وقت إنشاء الطلب. لا يتم تحصيل دفعة في هذه الخطوة.</p><button disabled={busy} onClick={placeOrder} className="justify-self-start rounded-full bg-[#e8c638] px-6 py-3 text-sm font-semibold disabled:opacity-50">{busy ? 'جارٍ إرسال الطلب…' : 'إنشاء طلب الجملة'}</button>{message && <p role="status" className="text-sm text-rose-700">{message}</p>}</> : <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">السلة فارغة. أضف منتجات من الكتالوج أولاً.</div>}</div>;
}
