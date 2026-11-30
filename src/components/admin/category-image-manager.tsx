'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { saveCategoryImagePath } from '@/app/admin/actions';

const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };

export function CategoryImageManager({ categoryId, imagePath }: { categoryId: string; imagePath: string | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const router = useRouter();
  const preview = file ? URL.createObjectURL(file) : null;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const source = preview ?? (imagePath ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/dream-storefront/${imagePath.split('/').map(encodeURIComponent).join('/')}` : null);

  async function upload() {
    if (!file || busy) return;
    if (!extensions[file.type] || file.size > 10 * 1024 * 1024) { setMessage('الصيغ المسموحة JPEG وPNG وWebP وAVIF، بحد أقصى 10MB.'); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setMessage('تعذر الاتصال بـ Supabase.'); return; }
    setBusy(true); setMessage('جارٍ رفع صورة القسم…');
    const path = `categories/${categoryId}/${crypto.randomUUID()}.${extensions[file.type]}`;
    const { error } = await supabase.storage.from('dream-storefront').upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setMessage(error.message); setBusy(false); return; }
    const result = await saveCategoryImagePath(categoryId, path);
    if (!result.ok) { await supabase.storage.from('dream-storefront').remove([path]); setMessage(result.message); setBusy(false); return; }
    setMessage(result.message); setFile(null); setBusy(false); router.refresh();
  }

  return <section className="mt-5 grid max-w-2xl gap-3 rounded-2xl border border-stone-200 bg-white p-5"><div><h2 className="font-semibold">صورة القسم</h2><p className="mt-1 text-xs text-stone-500">تظهر للعامة في قائمة الأقسام. الصيغ المسموحة حتى 10MB.</p></div>{source ? <div className="relative aspect-[16/7] max-w-md overflow-hidden rounded-xl bg-stone-50"><Image src={source} alt="معاينة صورة القسم" fill unoptimized className="object-cover"/></div> : <p className="text-sm text-stone-400">لا توجد صورة محفوظة.</p>}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setFile(event.target.files?.[0] ?? null)}/><button type="button" disabled={!file || busy} onClick={() => void upload()} className="justify-self-start rounded-full bg-[#17160f] px-5 py-3 text-sm text-white disabled:opacity-50">{busy ? 'جارٍ الرفع…' : 'حفظ الصورة'}</button>{message && <p role="status" className="text-sm text-stone-600">{message}</p>}</section>;
}
