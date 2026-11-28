'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { BarcodeScanner } from '@/components/barcode-scanner';

export function BarcodeProductSearch({ initialTerm = '', category = '' }: { initialTerm?: string; category?: string }) {
  const [term, setTerm] = useState(initialTerm);
  const router = useRouter();
  const onDetected = useCallback((barcode: string) => {
    setTerm(barcode);
    const params = new URLSearchParams({ barcode });
    if (category) params.set('category', category);
    router.push(`/products?${params.toString()}`);
  }, [category, router]);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (term.trim()) params.set('q', term.trim().slice(0, 80));
    if (category) params.set('category', category);
    router.push(`/products${params.size ? `?${params.toString()}` : ''}`);
  }
  return <form onSubmit={submit} className="mb-6 flex max-w-2xl gap-2">
    <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-stone-200 bg-white px-4"><Search className="h-4 w-4 shrink-0 text-stone-400"/><input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="ابحث بالاسم أو SKU أو الباركود" className="w-full bg-transparent py-3 text-sm outline-none"/></label>
    {category && <input type="hidden" name="category" value={category}/>}
    <button className="rounded-xl bg-[#17160f] px-4 text-sm text-white">بحث</button>
    <BarcodeScanner compact onDetected={onDetected}/>
  </form>;
}
