'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { completePosSale, type PosSaleResult } from './actions';

export type PosProduct = { id: string; name: string; sku: string; barcode: string | null; publicPrice: number; categoryId: string | null; stockByWarehouse: Record<string, number>; imageUrl: string | null };
type Category = { id: string; name: string };
type Branch = { id: string; name: string };
type Warehouse = { id: string; name: string; branchId: string | null };
type CartItem = PosProduct & { quantity: number; discount: number; available: number };

export function PosTerminal({ products, categories, branches, warehouses, initialBranchId, initialWarehouseId, canDiscount }: { products: PosProduct[]; categories: Category[]; branches: Branch[]; warehouses: Warehouse[]; initialBranchId: string; initialWarehouseId: string; canDiscount: boolean }) {
  const [categoryId, setCategoryId] = useState('');
  const [query, setQuery] = useState('');
  const [branchId, setBranchId] = useState(initialBranchId);
  const [warehouseId, setWarehouseId] = useState(initialWarehouseId);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [method, setMethod] = useState<'cash' | 'instapay' | 'vodafone_cash' | 'bank_transfer' | 'card'>('cash');
  const [paid, setPaid] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PosSaleResult | null>(null);

  const visible = useMemo(() => products.map((product) => ({ ...product, available: product.stockByWarehouse[warehouseId] ?? 0 })).filter((product) => {
    const needle = query.trim().toLocaleLowerCase();
    return (!categoryId || product.categoryId === categoryId) && (!needle || `${product.name} ${product.sku} ${product.barcode ?? ''}`.toLocaleLowerCase().includes(needle));
  }), [products, categoryId, query, warehouseId]);
  const subtotal = cart.reduce((sum, item) => sum + item.publicPrice * item.quantity, 0);
  const discount = cart.reduce((sum, item) => sum + item.discount, 0);
  const total = subtotal - discount;
  const paidAmount = paid === '' ? total : Number(paid);
  const allowedWarehouses = warehouses.filter((warehouse) => !branchId || warehouse.branchId === branchId);
  const hasInsufficientStock = cart.some((item) => item.quantity > item.available);
  const add = (product: PosProduct & { available: number }) => setCart((current) => {
    const existing = current.find((item) => item.id === product.id);
    if (existing) return current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity < item.available ? item.quantity + 1 : item.quantity } : item);
    return [...current, { ...product, quantity: 1, discount: 0 }];
  });
  const update = (id: string, patch: Partial<CartItem>) => setCart((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item).filter((item) => item.quantity > 0));

  async function submit() {
    if (!cart.length || !branchId || !warehouseId || busy) return;
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > total) { setResult({ ok: false, message: 'أدخل مبلغًا مدفوعًا صحيحًا لا يتجاوز الإجمالي.' }); return; }
    setBusy(true); setResult(null);
    const response = await completePosSale({ branchId, warehouseId, customerAccountId: null, items: cart.map((item) => ({ productId: item.id, quantity: item.quantity, discount: item.discount })), paymentMethod: method, paidAmount, idempotencyKey: crypto.randomUUID(), notes });
    setBusy(false); setResult(response);
    if (response.ok) { setCart([]); setNotes(''); setPaid(''); }
  }

  return <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
    <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap gap-2 border-b border-stone-100 pb-4"><button onClick={() => setCategoryId('')} className={`rounded-full px-4 py-2 text-sm ${!categoryId ? 'bg-[#17160f] text-white' : 'bg-stone-100 text-stone-700'}`}>الكل</button>{categories.map((category) => <button key={category.id} onClick={() => setCategoryId(category.id)} className={`rounded-full px-4 py-2 text-sm ${categoryId === category.id ? 'bg-[#17160f] text-white' : 'bg-stone-100 text-stone-700'}`}>{category.name}</button>)}</div>
      <div className="my-4 grid gap-3 sm:grid-cols-2"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالاسم أو رمز المنتج أو الباركود" className="rounded-xl border border-stone-200 px-3 py-3 text-sm outline-none focus:border-[#b49619]"/><select value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setCart([]); }} className="rounded-xl border border-stone-200 px-3 py-3 text-sm"><option value="">اختر المخزن</option>{allowedWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.map((product) => <button key={product.id} type="button" onClick={() => add(product)} aria-label={`إضافة ${product.name} إلى الفاتورة`} className="grid min-h-44 gap-2 rounded-2xl border border-stone-200 p-3 text-right transition hover:border-[#c6a41d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c6a41d]">{product.imageUrl ? <Image src={product.imageUrl} alt="" width={160} height={100} unoptimized className="h-24 w-full rounded-xl object-cover"/> : <div className="h-24 rounded-xl bg-stone-100"/>}<span className="line-clamp-2 text-sm font-semibold">{product.name}</span><span dir="ltr" className="text-xs text-stone-500">{product.sku}</span><span className="flex items-center justify-between text-xs"><b>{product.publicPrice.toLocaleString('ar-EG')} ج.م</b><em className={product.available ? 'not-italic text-emerald-700' : 'not-italic text-rose-700'}>{product.available > 0 ? `${product.available} متاح` : 'نفد المخزون'}</em></span></button>)}</div>
      {!visible.length && <p className="py-10 text-center text-sm text-stone-500">لا توجد منتجات مطابقة أو متاحة في المخزن المختار.</p>}
    </section>
    <aside className="grid content-start gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm xl:sticky xl:top-4 xl:h-fit">
      <div><h1 className="text-lg font-bold">نقطة البيع</h1><p className="mt-1 text-xs text-stone-500">تُراجع قاعدة البيانات الرصيد والسعر قبل اعتماد الفاتورة.</p></div>
      <label className="grid gap-1 text-xs text-stone-600">الفرع<select value={branchId} onChange={(event) => { setBranchId(event.target.value); setWarehouseId(''); }} className="rounded-xl border border-stone-200 px-3 py-2 text-sm">{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
      <div className="max-h-80 overflow-y-auto rounded-xl border border-stone-100">{cart.length ? cart.map((item) => <div key={item.id} className="grid gap-2 border-b border-stone-100 p-3 last:border-0"><div className="flex justify-between gap-3 text-sm font-medium"><span>{item.name}</span><button type="button" onClick={() => update(item.id, { quantity: 0 })} className="text-rose-700">حذف</button></div><div className="flex items-center justify-between gap-2"><div className="flex items-center rounded-lg border"><button type="button" onClick={() => update(item.id, { quantity: item.quantity - 1 })} className="px-3 py-1">−</button><span className="min-w-9 text-center text-sm">{item.quantity}</span><button type="button" disabled={item.quantity >= item.available} onClick={() => update(item.id, { quantity: Math.min(item.available, item.quantity + 1) })} className="px-3 py-1 disabled:opacity-40">+</button></div><span className="text-xs">{(item.publicPrice * item.quantity - item.discount).toLocaleString('ar-EG')} ج.م</span></div>{item.quantity > item.available && <p className="text-xs text-rose-700">الرصيد المتاح {item.available}؛ أضف رصيدًا للمخزن قبل اعتماد البيع.</p>}{canDiscount && <label className="flex items-center gap-2 text-xs text-stone-500">خصم السطر<input type="number" min="0" max={item.publicPrice * item.quantity} value={item.discount} onChange={(event) => update(item.id, { discount: Math.max(0, Math.min(item.publicPrice * item.quantity, Number(event.target.value) || 0)) })} className="w-24 rounded border px-2 py-1"/></label>}</div>) : <p className="p-6 text-center text-sm text-stone-500">أضف المنتجات إلى السلة.</p>}</div>
      <div className="grid gap-2 rounded-xl bg-stone-50 p-3 text-sm"><div className="flex justify-between"><span>الإجمالي الفرعي</span><b>{subtotal.toLocaleString('ar-EG')} ج.م</b></div><div className="flex justify-between"><span>الخصم</span><b>{discount.toLocaleString('ar-EG')} ج.م</b></div><div className="flex justify-between border-t border-stone-200 pt-2 text-base"><span>الإجمالي</span><b>{total.toLocaleString('ar-EG')} ج.م</b></div></div>
      <div className="grid grid-cols-2 gap-2"><label className="grid gap-1 text-xs text-stone-600">الدفع<select value={method} onChange={(event) => setMethod(event.target.value as typeof method)} className="rounded-xl border px-2 py-2 text-sm"><option value="cash">نقدي</option><option value="instapay">إنستا باي</option><option value="vodafone_cash">فودافون كاش</option><option value="bank_transfer">تحويل بنكي</option><option value="card">بطاقة</option></select></label><label className="grid gap-1 text-xs text-stone-600">المدفوع<input type="number" min="0" max={total} value={paid} onChange={(event) => setPaid(event.target.value)} placeholder={String(total)} className="rounded-xl border px-2 py-2 text-sm"/></label></div>
      <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} placeholder="ملاحظات البيع (اختياري)" className="min-h-20 rounded-xl border border-stone-200 p-3 text-sm"/>
      <button onClick={submit} disabled={!cart.length || !warehouseId || busy || hasInsufficientStock} className="rounded-xl bg-[#e8c638] px-4 py-3 text-sm font-bold text-stone-900 disabled:opacity-50">{busy ? 'جارٍ اعتماد البيع…' : 'اعتماد البيع وإصدار الفاتورة'}</button>
      {result && <p role={result.ok ? 'status' : 'alert'} className={`rounded-xl p-3 text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{result.message}{result.invoiceNumber ? ` رقم الفاتورة: ${result.invoiceNumber}` : ''}</p>}
    </aside>
  </div>;
}
