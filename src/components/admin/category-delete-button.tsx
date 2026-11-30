'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteCategory } from '@/app/admin/actions';

type Option = { id: string; name: string };
export function CategoryDeleteButton({ categoryId, choices }: { categoryId: string; choices: Option[] }) {
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const router = useRouter();
  async function remove() {
    if (!window.confirm('سيُحذف القسم. إن كان يحتوي منتجات أو أقسامًا فرعية، حدد قسمًا بديلًا لنقلها إليه. هل تريد المتابعة؟')) return;
    setBusy(true); const result = await deleteCategory(categoryId, target || null); setMessage(result.message); setBusy(false); if (result.ok) router.refresh();
  }
  return <div className="flex flex-wrap items-center gap-2"><select aria-label="القسم البديل لنقل المنتجات والأقسام الفرعية" value={target} onChange={(event) => setTarget(event.target.value)} className="max-w-52 rounded-lg border border-stone-200 px-2 py-2 text-xs"><option value="">حذف دون نقل</option>{choices.filter((choice) => choice.id !== categoryId).map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}</select><button type="button" disabled={busy} onClick={() => void remove()} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-700">{busy ? 'جارٍ الحذف…' : 'حذف'}</button>{message && <span role="status" className="basis-full text-xs text-stone-600">{message}</span>}</div>;
}
