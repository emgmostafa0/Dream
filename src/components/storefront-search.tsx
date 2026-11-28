'use client';

import Image from 'next/image';
import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { productImageUrl } from '@/lib/storefront/images';

type Result = { id: string; name: string; sku: string; brand: string | null; product_images: { storage_path: string; alt_text: string | null; sort_order: number }[] };

export function StorefrontSearch() {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    const q = term.trim().slice(0, 80);
    if (timer.current) clearTimeout(timer.current);
    if (q.length < 2) {
      timer.current = setTimeout(() => { setResults([]); setLoading(false); }, 0);
      return () => { if (timer.current) clearTimeout(timer.current); };
    }
    timer.current = setTimeout(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) { setLoading(false); return; }
      setLoading(true);
      const escaped = q.replace(/[%,()]/g, ' ');
      const { data } = await supabase.from('products').select('id,name,sku,brand,product_images(storage_path,alt_text,sort_order)').eq('active', true).or(`name.ilike.%${escaped}%,name_en.ilike.%${escaped}%,sku.ilike.%${escaped}%,barcode.ilike.%${escaped}%,brand.ilike.%${escaped}%,description.ilike.%${escaped}%`).limit(6);
      setResults((data ?? []) as Result[]); setLoading(false); setOpen(true);
    }, 280);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [term]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = term.trim();
    if (q) router.push(`/products?q=${encodeURIComponent(q)}`);
  }

  return <form onSubmit={submit} role="search" className="relative order-3 flex w-full items-center rounded-xl border border-stone-200 bg-stone-50 px-3 focus-within:border-[#d0ad21] lg:order-none lg:mx-2 lg:flex-1">
    <Search className="h-5 w-5 shrink-0 text-stone-500"/><input value={term} onChange={(event) => { setTerm(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 160)} aria-label="ابحث عن منتج أو رمز" placeholder="ابحث بالاسم أو SKU أو الباركود أو العلامة التجارية" autoComplete="off" className="h-11 w-full bg-transparent px-3 text-sm outline-none"/><button className="rounded-lg bg-[#e8c638] px-4 py-2 text-xs font-bold">بحث</button>
    {open && term.trim().length >= 2 && <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-stone-200 bg-white p-2 shadow-xl"><p className="px-3 py-2 text-[11px] text-stone-500">{loading ? 'جارٍ البحث…' : results.length ? 'نتائج من الكتالوج المنشور' : 'لا توجد نتائج مطابقة'}</p>{results.map((product) => { const image = [...(product.product_images ?? [])].sort((a,b) => a.sort_order-b.sort_order)[0]; const url = image ? productImageUrl(image.storage_path) : null; return <Link key={product.id} href={`/products/${product.id}`} onMouseDown={(event) => event.preventDefault()} className="flex items-center gap-3 rounded-xl p-2 hover:bg-stone-50"><span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-stone-50">{url ? <Image src={url} alt={image.alt_text || product.name} fill unoptimized className="object-contain p-1"/> : null}</span><span className="min-w-0"><span className="block truncate text-sm font-medium">{product.name}</span><span className="mt-1 block truncate text-[11px] text-stone-500">{product.brand || 'DREAM'} · {product.sku}</span></span></Link>; })}<Link href={`/products?q=${encodeURIComponent(term.trim())}`} onMouseDown={(event) => event.preventDefault()} className="mt-1 block rounded-xl px-3 py-2 text-xs font-semibold text-[#80680d] hover:bg-[#f8f1cf]">عرض كل النتائج ←</Link></div>}
  </form>;
}
