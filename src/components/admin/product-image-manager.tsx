'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { deleteProductImage, reorderProductImages, saveProductImageReferences } from '@/app/admin/product-image-actions';

type ProductImage = { id: string; storage_path: string; alt_text: string | null; sort_order: number };
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const maxBytes = 5 * 1024 * 1024;

function publicUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/product-images/${path.split('/').map(encodeURIComponent).join('/')}` : '';
}

export function ProductImageManager({ productId, initialImages }: { productId: string; initialImages: ProductImage[] }) {
  const [images, setImages] = useState([...initialImages].sort((a, b) => a.sort_order - b.sort_order));
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews]);
  const supabase = createSupabaseBrowserClient();

  async function upload() {
    if (!supabase || !files.length || busy) return;
    setBusy(true); setMessage('');
    const paths: string[] = [];
    try {
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        if (!allowedTypes.has(file.type) || file.size > maxBytes) throw new Error(`تحقق من نوع وحجم الصورة: ${file.name}`);
        const ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
        const path = `products/${productId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' });
        if (error) throw new Error(error.message);
        paths.push(path);
        setMessage(`جارٍ رفع الصور (${index + 1}/${files.length})`);
      }
      const result = await saveProductImageReferences(productId, [...images.map((image) => image.storage_path), ...paths]);
      if (!result.ok) {
        await supabase.storage.from('product-images').remove(paths);
        throw new Error(result.message);
      }
      const additions = paths.map((storage_path, index) => ({ id: `pending-${index}-${Date.now()}`, storage_path, alt_text: 'صورة المنتج', sort_order: images.length + index }));
      setImages((current) => [...current, ...additions]); setFiles([]); setMessage(result.message);
      window.location.reload();
    } catch (error) {
      if (paths.length) await supabase.storage.from('product-images').remove(paths);
      setMessage(error instanceof Error ? error.message : 'تعذر رفع الصور.');
    } finally { setBusy(false); }
  }

  async function move(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= images.length || busy) return;
    const ordered = [...images]; [ordered[index], ordered[nextIndex]] = [ordered[nextIndex], ordered[index]];
    setBusy(true); setMessage('');
    const result = await reorderProductImages(productId, ordered.map((image) => image.id));
    if (result.ok) setImages(ordered);
    setMessage(result.message); setBusy(false);
  }

  async function remove(image: ProductImage) {
    if (busy) return;
    setBusy(true); setMessage('');
    const result = await deleteProductImage(productId, image.id);
    if (result.ok) setImages((current) => current.filter((item) => item.id !== image.id));
    setMessage(result.message); setBusy(false);
  }

  return <section className="mt-6 grid gap-4 rounded-2xl border border-stone-200 bg-white p-5">
    <div><h2 className="font-semibold">صور المنتج</h2><p className="mt-1 text-xs text-stone-500">JPEG أو PNG أو WebP أو AVIF، بحد أقصى 5 ميغابايت للصورة. الصورة الأولى هي الرئيسية.</p></div>
    {images.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{images.map((image, index) => <div key={image.id} className="rounded-xl border border-stone-200 p-2"><div className="relative aspect-square overflow-hidden rounded-lg bg-stone-50"><Image src={publicUrl(image.storage_path)} alt={image.alt_text || 'صورة المنتج'} fill unoptimized sizes="(max-width: 640px) 50vw, 180px" className="object-contain" />{index === 0 && <span className="absolute right-2 top-2 rounded-full bg-[#e8c638] px-2 py-1 text-[10px] font-semibold">رئيسية</span>}</div><div className="mt-2 flex flex-wrap justify-between gap-1 text-xs"><button type="button" disabled={index === 0 || busy} onClick={() => void move(index, -1)}>↑ للأعلى</button><button type="button" disabled={index === images.length - 1 || busy} onClick={() => void move(index, 1)}>↓ للأسفل</button><button type="button" disabled={busy} onClick={() => void remove(image)} className="text-rose-700">حذف</button></div></div>)}</div> : <p className="rounded-xl border border-dashed border-stone-200 p-5 text-center text-sm text-stone-400">لا توجد صور لهذا المنتج بعد.</p>}
    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="text-sm file:ml-3 file:rounded-full file:border-0 file:bg-[#f7f2df] file:px-4 file:py-2" />
    {!!previews.length && <div className="flex flex-wrap gap-2">{previews.map(({ file, url }) => <div key={`${file.name}-${file.lastModified}`} className="relative h-20 w-20 overflow-hidden rounded-lg border"><Image src={url} alt={file.name} fill unoptimized className="object-cover" /></div>)}</div>}
    <button type="button" disabled={!files.length || busy} onClick={() => void upload()} className="justify-self-start rounded-full bg-[#17160f] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'جارٍ المعالجة…' : `رفع ${files.length ? `(${files.length})` : 'الصور المختارة'}`}</button>
    {message && <p role="status" className="text-sm text-stone-600">{message}</p>}
  </section>;
}
