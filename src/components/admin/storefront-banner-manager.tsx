'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  addBannerImages, createBanner, deleteBanner, deleteBannerImage, reorderBannerImages,
  toggleBanner, toggleBannerImage, updateBanner, updateBannerImage,
} from '@/app/admin/storefront-actions';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

type Slide = { id: string; storage_path: string; mobile_storage_path: string | null; title: string | null; description: string | null; href: string | null; active: boolean; sort_order: number };
type Banner = { id: string; title: string; subtitle: string | null; active: boolean; sort_order: number; starts_at: string | null; ends_at: string | null; storefront_banner_images: Slide[] };
type DraftSlide = { key: string; file: File; preview: string; mobileFile?: File; mobilePreview?: string; status: string };
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
const publicUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/dream-storefront/${path.split('/').map(encodeURIComponent).join('/')}`;

async function imageExtension(file: File) {
  if (!extensions[file.type] || file.size > 10 * 1024 * 1024 || file.size === 0) throw new Error('الصيغ المسموحة JPEG وPNG وWebP وAVIF، بحد أقصى 10MB للصورة.');
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  const avif = String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp' && /^(avif|avis)$/.test(String.fromCharCode(...bytes.slice(8, 12)));
  const detected = jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : avif ? 'image/avif' : null;
  if (!detected || detected !== file.type) throw new Error('محتوى الملف لا يطابق نوع الصورة المحدد.');
  const bitmap = await createImageBitmap(file);
  const validDimensions = bitmap.width > 0 && bitmap.height > 0;
  bitmap.close();
  if (!validDimensions) throw new Error('تعذر قراءة أبعاد الصورة.');
  return extensions[file.type];
}

async function uploadImage(file: File) {
  const extension = await imageExtension(file);
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error('تعذر الاتصال بـ Supabase.');
  const path = `banners/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('dream-storefront').upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
  if (error) throw new Error(`فشل رفع ${file.name}: ${error.message}`);
  return path;
}

function toInputDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function reordered(ids: string[], index: number, direction: -1 | 1) {
  const next = [...ids];
  const [moved] = next.splice(index, 1);
  next.splice(index + direction, 0, moved);
  return next;
}

export function StorefrontBannerManager({ initial }: { initial: Banner[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useState<DraftSlide[]>([]);

  function selectFiles(files: FileList | null) {
    if (!files?.length) return;
    setDrafts((current) => [...current, ...Array.from(files).map((file) => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file), status: 'جاهزة للتحقق والرفع' }))]);
  }

  function removeDraft(key: string) {
    setDrafts((current) => {
      const removed = current.find((slide) => slide.key === key);
      if (removed) { URL.revokeObjectURL(removed.preview); if (removed.mobilePreview) URL.revokeObjectURL(removed.mobilePreview); }
      return current.filter((slide) => slide.key !== key);
    });
  }

  function moveDraft(index: number, direction: -1 | 1) {
    setDrafts((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next;
    });
  }

  async function setMobileDraft(key: string, file?: File) {
    if (!file) return;
    try {
      await imageExtension(file);
      const preview = URL.createObjectURL(file);
      setDrafts((current) => current.map((slide) => {
        if (slide.key !== key) { URL.revokeObjectURL(preview); return slide; }
        if (slide.mobilePreview) URL.revokeObjectURL(slide.mobilePreview);
        return { ...slide, mobileFile: file, mobilePreview: preview };
      }));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'ملف صورة الهاتف غير صالح.'); }
  }

  async function submitCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage('');
    if (!drafts.length) { setMessage('اختر صورة واحدة على الأقل.'); return; }
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const uploaded: string[] = [];
    try {
      const slides = [];
      for (const [index, draft] of drafts.entries()) {
        setDrafts((current) => current.map((item) => item.key === draft.key ? { ...item, status: `جارٍ التحقق والرفع ${index + 1} من ${drafts.length}` } : item));
        const path = await uploadImage(draft.file); uploaded.push(path);
        let mobilePath: string | undefined;
        if (draft.mobileFile) { mobilePath = await uploadImage(draft.mobileFile); uploaded.push(mobilePath); }
        slides.push({ path, mobilePath, title: '', description: '', href: '' });
        setDrafts((current) => current.map((item) => item.key === draft.key ? { ...item, status: 'اكتمل الرفع والتحقق' } : item));
      }
      const result = await createBanner({
        title: String(form.get('title') ?? ''), subtitle: String(form.get('subtitle') ?? ''),
        startsAt: String(form.get('starts_at') ?? '') || undefined, endsAt: String(form.get('ends_at') ?? '') || undefined,
        active: form.get('active') === 'on', slides,
      });
      if (!result.ok) throw new Error(result.message);
      setMessage(result.message); drafts.forEach((slide) => { URL.revokeObjectURL(slide.preview); if (slide.mobilePreview) URL.revokeObjectURL(slide.mobilePreview); }); setDrafts([]);
      (event.currentTarget as HTMLFormElement).reset(); router.refresh();
    } catch (error) {
      if (uploaded.length) await createSupabaseBrowserClient()?.storage.from('dream-storefront').remove(uploaded);
      setMessage(error instanceof Error ? error.message : 'تعذر حفظ الحملة.');
      setDrafts((current) => current.map((slide) => ({ ...slide, status: 'لم يكتمل الحفظ' })));
    } finally { setBusy(false); }
  }

  async function addImages(event: React.ChangeEvent<HTMLInputElement>, bannerId: string) {
    const files = Array.from(event.target.files ?? []); event.target.value = '';
    if (!files.length) return;
    setBusy(true); setMessage('');
    const uploaded: string[] = [];
    try {
      const slides = [];
      for (const file of files) { const path = await uploadImage(file); uploaded.push(path); slides.push({ path }); }
      const result = await addBannerImages(bannerId, slides);
      if (!result.ok) throw new Error(result.message);
      setMessage(result.message); router.refresh();
    } catch (error) {
      if (uploaded.length) await createSupabaseBrowserClient()?.storage.from('dream-storefront').remove(uploaded);
      setMessage(error instanceof Error ? error.message : 'تعذر إضافة الصور.');
    } finally { setBusy(false); }
  }

  async function editSlide(event: React.FormEvent<HTMLFormElement>, slide: Slide) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setMessage('');
    const form = new FormData(event.currentTarget);
    const desktopFile = form.get('replacement');
    const mobileFile = form.get('mobile');
    const uploaded: string[] = [];
    try {
      const path = desktopFile instanceof File && desktopFile.size ? await uploadImage(desktopFile) : slide.storage_path;
      if (path !== slide.storage_path) uploaded.push(path);
      let mobilePath = slide.mobile_storage_path ?? undefined;
      if (mobileFile instanceof File && mobileFile.size) { mobilePath = await uploadImage(mobileFile); uploaded.push(mobilePath); }
      const result = await updateBannerImage(slide.id, { path, mobilePath, title: String(form.get('title') ?? ''), description: String(form.get('description') ?? ''), href: String(form.get('href') ?? '') });
      if (!result.ok) throw new Error(result.message);
      setMessage(result.message); router.refresh();
    } catch (error) {
      if (uploaded.length) await createSupabaseBrowserClient()?.storage.from('dream-storefront').remove(uploaded);
      setMessage(error instanceof Error ? error.message : 'تعذر تعديل الصورة.');
    } finally { setBusy(false); }
  }

  async function editCampaign(event: React.FormEvent<HTMLFormElement>, banner: Banner) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setMessage('');
    const form = new FormData(event.currentTarget);
    const result = await updateBanner(banner.id, { title: String(form.get('title') ?? ''), subtitle: String(form.get('subtitle') ?? ''), startsAt: String(form.get('starts_at') ?? '') || undefined, endsAt: String(form.get('ends_at') ?? '') || undefined });
    setMessage(result.message); setBusy(false); if (result.ok) router.refresh();
  }

  async function run(action: () => Promise<{ ok: boolean; message: string }>) {
    if (busy) return;
    setBusy(true); setMessage(''); const result = await action(); setMessage(result.message); setBusy(false); if (result.ok) router.refresh();
  }

  return <div className="grid gap-6">
    <form onSubmit={(event) => void submitCampaign(event)} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 md:grid-cols-2">
      <h2 className="font-semibold md:col-span-2">إنشاء حملة بنرات</h2>
      <label className="grid gap-1 text-sm">اسم الحملة<input name="title" required maxLength={160} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">وصف الحملة<input name="subtitle" maxLength={300} className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">بداية العرض<input name="starts_at" type="datetime-local" className="rounded-lg border px-3 py-2"/></label>
      <label className="grid gap-1 text-sm">نهاية العرض<input name="ends_at" type="datetime-local" className="rounded-lg border px-3 py-2"/></label>
      <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked/> نشر الحملة مباشرة عند الحفظ</label>
      <label className="grid gap-1 text-sm md:col-span-2">صور الحملة (يمكن اختيار عدة صور)<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => selectFiles(event.target.files)} className="rounded-lg border px-3 py-2"/><span className="text-xs text-stone-500">حتى 20 صورة، 10MB للصورة. يمكنك إضافة صورة هاتف اختيارية لكل صورة.</span></label>
      {drafts.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 md:col-span-2">{drafts.map((slide, index) => <article key={slide.key} className="rounded-xl border p-3"><div className="relative aspect-[16/8] overflow-hidden rounded-lg bg-stone-100"><Image src={slide.preview} alt={`معاينة الصورة ${index + 1}`} fill unoptimized className="object-contain"/></div><p className="mt-2 truncate text-xs">{index === 0 ? 'الصورة الأولى' : `الصورة ${index + 1}`} · {slide.file.name}</p><p role="status" className="mt-1 text-xs text-stone-500">{slide.status}</p>{slide.mobilePreview && <div className="relative mt-2 aspect-[9/12] max-h-40 overflow-hidden rounded-lg bg-stone-100"><Image src={slide.mobilePreview} alt="معاينة صورة الهاتف" fill unoptimized className="object-contain"/></div>}<label className="mt-2 grid gap-1 text-xs">صورة الهاتف (اختيارية)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void setMobileDraft(slide.key, event.target.files?.[0])}/></label><div className="mt-2 flex gap-2"><button type="button" disabled={busy || index === 0} onClick={() => moveDraft(index, -1)} className="rounded-full border px-3 py-1 text-xs">للأعلى</button><button type="button" disabled={busy || index === drafts.length - 1} onClick={() => moveDraft(index, 1)} className="rounded-full border px-3 py-1 text-xs">للأسفل</button><button type="button" disabled={busy} onClick={() => removeDraft(slide.key)} className="rounded-full border border-rose-200 px-3 py-1 text-xs text-rose-700">حذف</button></div></article>)}</div>}
      <button disabled={busy} className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-bold disabled:opacity-50 md:col-span-2">{busy ? 'جارٍ التحقق من الصور ورفعها وحفظها…' : 'حفظ الحملة والصور'}</button>
    </form>

    {initial.map((banner) => {
      const slides = [...(banner.storefront_banner_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
      return <article key={banner.id} className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-5">
        <form onSubmit={(event) => void editCampaign(event, banner)} className="grid gap-3 md:grid-cols-2">
          <h2 className="font-semibold md:col-span-2">إعدادات الحملة · {banner.active ? 'منشورة' : 'متوقفة'}</h2>
          <label className="grid gap-1 text-sm">اسم الحملة<input name="title" required maxLength={160} defaultValue={banner.title} className="rounded-lg border px-3 py-2"/></label>
          <label className="grid gap-1 text-sm">وصف الحملة<input name="subtitle" maxLength={300} defaultValue={banner.subtitle ?? ''} className="rounded-lg border px-3 py-2"/></label>
          <label className="grid gap-1 text-sm">بداية العرض<input name="starts_at" type="datetime-local" defaultValue={toInputDate(banner.starts_at)} className="rounded-lg border px-3 py-2"/></label>
          <label className="grid gap-1 text-sm">نهاية العرض<input name="ends_at" type="datetime-local" defaultValue={toInputDate(banner.ends_at)} className="rounded-lg border px-3 py-2"/></label>
          <div className="flex flex-wrap gap-2 md:col-span-2"><button disabled={busy} className="rounded-full bg-[#17160f] px-4 py-2 text-xs text-white">حفظ إعدادات الحملة</button><button type="button" disabled={busy} onClick={() => void run(() => toggleBanner(banner.id, !banner.active))} className="rounded-full border px-4 py-2 text-xs">{banner.active ? 'إيقاف الحملة' : 'تفعيل الحملة'}</button><button type="button" disabled={busy} onClick={() => { if (confirm('هل تريد حذف الحملة وجميع صورها؟')) void run(() => deleteBanner(banner.id)); }} className="rounded-full border border-rose-200 px-4 py-2 text-xs text-rose-700">حذف الحملة وصورها</button></div>
        </form>
        <label className="grid gap-1 text-sm">إضافة صور للحملة<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={(event) => void addImages(event, banner.id)} className="rounded-lg border px-3 py-2"/></label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{slides.map((slide, index) => <form key={slide.id} onSubmit={(event) => void editSlide(event, slide)} className="grid content-start gap-2 rounded-xl border p-3">
          <div className="relative aspect-[16/8] overflow-hidden rounded-lg bg-stone-100"><Image src={publicUrl(slide.storage_path)} alt={slide.title || banner.title} fill unoptimized sizes="(max-width: 640px) 100vw, 33vw" className="object-contain"/></div>
          <p className="text-xs font-semibold">{index === 0 ? 'الصورة الأولى' : `الصورة ${index + 1}`} · {slide.active ? 'مفعلة' : 'متوقفة'}</p>
          {slide.mobile_storage_path && <div className="relative aspect-[9/12] max-h-36 overflow-hidden rounded-lg bg-stone-100"><Image src={publicUrl(slide.mobile_storage_path)} alt="نسخة الهاتف" fill unoptimized className="object-contain"/></div>}
          <input name="title" maxLength={160} defaultValue={slide.title ?? ''} placeholder="عنوان اختياري" className="rounded-lg border px-3 py-2 text-sm"/>
          <input name="description" maxLength={300} defaultValue={slide.description ?? ''} placeholder="وصف اختياري" className="rounded-lg border px-3 py-2 text-sm"/>
          <input name="href" defaultValue={slide.href ?? ''} placeholder="رابط داخلي اختياري مثل /products" pattern="/(?!/).*" className="rounded-lg border px-3 py-2 text-sm"/>
          <label className="grid gap-1 text-xs">استبدال صورة الكمبيوتر<input name="replacement" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="text-xs"/></label>
          <label className="grid gap-1 text-xs">إضافة أو استبدال صورة الهاتف<input name="mobile" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="text-xs"/></label>
          <div className="flex flex-wrap gap-2"><button disabled={busy} className="rounded-full bg-[#17160f] px-3 py-1.5 text-xs text-white">حفظ الصورة</button><button type="button" disabled={busy || index === 0} onClick={() => void run(() => reorderBannerImages(banner.id, reordered(slides.map((item) => item.id), index, -1)))} className="rounded-full border px-3 py-1.5 text-xs">↑</button><button type="button" disabled={busy || index === slides.length - 1} onClick={() => void run(() => reorderBannerImages(banner.id, reordered(slides.map((item) => item.id), index, 1)))} className="rounded-full border px-3 py-1.5 text-xs">↓</button><button type="button" disabled={busy} onClick={() => void run(() => toggleBannerImage(slide.id, !slide.active))} className="rounded-full border px-3 py-1.5 text-xs">{slide.active ? 'تعطيل' : 'تفعيل'}</button><button type="button" disabled={busy} onClick={() => { if (confirm('حذف هذه الصورة من الحملة؟')) void run(() => deleteBannerImage(slide.id)); }} className="rounded-full border border-rose-200 px-3 py-1.5 text-xs text-rose-700">حذف</button></div>
        </form>)}</div>
      </article>;
    })}
    {!initial.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-stone-500">لا توجد حملات بنرات محفوظة حتى الآن.</p>}
    {message && <p role="status" className="rounded-xl bg-stone-100 p-3 text-sm text-stone-700">{message}</p>}
  </div>;
}
