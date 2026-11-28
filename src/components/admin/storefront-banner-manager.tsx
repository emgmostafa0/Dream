'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { createBanner, deleteBanner, toggleBanner, updateBanner } from '@/app/admin/storefront-actions';

type Banner = { id: string; title: string; subtitle: string | null; href: string; storage_path: string; active: boolean; sort_order: number; starts_at: string | null; ends_at: string | null };
const mimeExt: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
const url = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/dream-storefront/${path.split('/').map(encodeURIComponent).join('/')}`;

export function StorefrontBannerManager({ initial }: { initial: Banner[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>, banner?: Banner) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setMessage('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const title = String(form.get('title') || ''); const subtitle = String(form.get('subtitle') || ''); const href = String(form.get('href') || '');
    const startsAt = String(form.get('starts_at') || '') || undefined; const endsAt = String(form.get('ends_at') || '') || undefined;
    const file = form.get('image'); const fileObj = file instanceof File && file.size ? file : null;
    if (!banner && !fileObj) { setMessage('اختر صورة للبنر.'); setBusy(false); return; }
    let uploadedPath: string | undefined;
    const supabase = createSupabaseBrowserClient();
    try {
      if (fileObj) {
        if (!mimeExt[fileObj.type] || fileObj.size > 10 * 1024 * 1024) throw new Error('الصيغ المسموحة JPEG وPNG وWebP وAVIF وبحجم أقصى 10MB.');
        if (!supabase) throw new Error('تعذر الاتصال بـ Supabase.');
        uploadedPath = `banners/${crypto.randomUUID()}.${mimeExt[fileObj.type]}`;
        const { error } = await supabase.storage.from('dream-storefront').upload(uploadedPath, fileObj, { contentType: fileObj.type, upsert: false });
        if (error) throw new Error(error.message);
      }
      const payload = { title, subtitle, href, path: uploadedPath, startsAt, endsAt };
      const result = banner ? await updateBanner(banner.id, payload) : uploadedPath ? await createBanner({ ...payload, path: uploadedPath }) : { ok: false, message: 'اختر صورة.' };
      if (!result.ok) { if (uploadedPath && supabase) await supabase.storage.from('dream-storefront').remove([uploadedPath]); throw new Error(result.message); }
      setMessage(result.message); setEditing(null); formElement.reset(); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'تعذر حفظ البنر.'); }
    finally { setBusy(false); }
  }

  async function changeActive(banner: Banner) { setBusy(true); const result = await toggleBanner(banner.id, !banner.active); setMessage(result.message); setBusy(false); router.refresh(); }
  async function remove(banner: Banner) { setBusy(true); const result = await deleteBanner(banner.id); setMessage(result.message); setBusy(false); router.refresh(); }

  return <div className="grid gap-6">
    <form onSubmit={(event) => void submit(event)} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 md:grid-cols-2">
      <h2 className="font-semibold md:col-span-2">إضافة بنر</h2>
      <label className="grid gap-1 text-sm">العنوان<input name="title" required maxLength={160} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">النص الإضافي<input name="subtitle" maxLength={300} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">الرابط الداخلي<input name="href" required defaultValue="/products" pattern="/(?!/).*" className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">الصورة<input name="image" type="file" required accept="image/jpeg,image/png,image/webp,image/avif" className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">يبدأ العرض<input name="starts_at" type="datetime-local" className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">ينتهي العرض<input name="ends_at" type="datetime-local" className="rounded-lg border px-3 py-2"/></label>
      <button disabled={busy} className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-bold disabled:opacity-50">{busy ? 'جارٍ الحفظ…' : 'حفظ البنر'}</button>
    </form>
    {initial.map((banner) => <article key={banner.id} className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 md:grid-cols-[200px_1fr]">
      <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-stone-100"><Image src={url(banner.storage_path)} alt={banner.title} fill unoptimized sizes="200px" className="object-cover"/></div>
      <div><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{banner.title}</h3><p className="mt-1 text-xs text-stone-500">{banner.subtitle || '—'} · {banner.href}</p></div><span className={`rounded-full px-3 py-1 text-xs ${banner.active ? 'bg-green-50 text-green-800' : 'bg-stone-100 text-stone-600'}`}>{banner.active ? 'مفعّل' : 'متوقف'}</span></div>
        {editing === banner.id ? <form onSubmit={(event) => void submit(event, banner)} className="mt-4 grid gap-2 sm:grid-cols-2"><input name="title" required maxLength={160} defaultValue={banner.title} className="rounded-lg border px-3 py-2 text-sm"/><input name="subtitle" maxLength={300} defaultValue={banner.subtitle || ''} className="rounded-lg border px-3 py-2 text-sm"/><input name="href" required defaultValue={banner.href} pattern="/(?!/).*" className="rounded-lg border px-3 py-2 text-sm"/><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="rounded-lg border px-3 py-2 text-sm"/><input name="starts_at" type="datetime-local" defaultValue={banner.starts_at?.slice(0,16)} className="rounded-lg border px-3 py-2 text-sm"/><input name="ends_at" type="datetime-local" defaultValue={banner.ends_at?.slice(0,16)} className="rounded-lg border px-3 py-2 text-sm"/><button disabled={busy} className="rounded-full bg-[#17160f] px-4 py-2 text-xs text-white">حفظ التعديل</button><button type="button" onClick={() => setEditing(null)} className="rounded-full border px-4 py-2 text-xs">إلغاء</button></form> : <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} onClick={() => void changeActive(banner)} className="rounded-full border px-4 py-2 text-xs">{banner.active ? 'إيقاف' : 'تفعيل'}</button><button disabled={busy} onClick={() => setEditing(banner.id)} className="rounded-full border px-4 py-2 text-xs">تعديل</button><button disabled={busy} onClick={() => void remove(banner)} className="rounded-full border border-rose-200 px-4 py-2 text-xs text-rose-700">حذف</button></div>}</div>
    </article>)}
    {message && <p role="status" className="text-sm text-stone-600">{message}</p>}
  </div>;
}
