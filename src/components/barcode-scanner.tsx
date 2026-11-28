'use client';

import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import type { IScannerControls } from '@zxing/browser';
import { Barcode, Flashlight, X } from 'lucide-react';

export function BarcodeScanner({ onDetected, compact = false }: { onDetected: (value: string) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const handled = useRef(false);

  function stopCamera() {
    controls.current?.stop();
    controls.current = null;
    const stream = video.current?.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
    setTorchOn(false);
    setTorchAvailable(false);
  }

  useEffect(() => () => {
    controls.current?.stop();
    const stream = video.current?.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!open || !video.current) return;
    let cancelled = false;
    handled.current = false;
    setError('');
    const reader = new BrowserMultiFormatReader();
    void reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' } } }, video.current, (result, _scanError, scannerControls) => {
      if (!controls.current) {
        controls.current = scannerControls;
        setTorchAvailable(Boolean(scannerControls.switchTorch));
      }
      if (result && !handled.current) {
        handled.current = true;
        const value = result.getText().trim();
        scannerControls.stop();
        controls.current = null;
        if (video.current?.srcObject instanceof MediaStream) video.current.srcObject.getTracks().forEach((track) => track.stop());
        setOpen(false);
        onDetected(value);
      }
    }).then((scannerControls) => {
      if (cancelled) scannerControls.stop();
      else if (!controls.current) {
        controls.current = scannerControls;
        setTorchAvailable(Boolean(scannerControls.switchTorch));
      }
    }).catch((cause: unknown) => {
      if (cancelled) return;
      const name = cause instanceof DOMException ? cause.name : '';
      setError(name === 'NotAllowedError' ? 'لم تسمح باستخدام الكاميرا. يمكنك إدخال الباركود يدوياً.' : name === 'NotFoundError' ? 'لم يتم العثور على كاميرا متاحة على هذا الجهاز.' : 'تعذر تشغيل الكاميرا. تأكد من فتح الموقع عبر HTTPS ومنح إذن الكاميرا.');
    });
    return () => { cancelled = true; stopCamera(); };
  }, [open, onDetected]);

  async function toggleTorch() {
    const switchTorch = controls.current?.switchTorch;
    if (!switchTorch) return;
    try { await switchTorch(!torchOn); setTorchOn((value) => !value); }
    catch { setError('الفلاش غير متاح في هذا الجهاز.'); }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#d8bc53] bg-white px-3 py-2.5 text-sm text-stone-800 hover:bg-[#fbf7e8] ${compact ? 'px-2' : ''}`}><Barcode className="h-4 w-4"/><span>{compact ? 'مسح' : 'مسح الباركود'}</span></button>
    {open && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { stopCamera(); setOpen(false); } }}>
      <section role="dialog" aria-modal="true" aria-labelledby="barcode-title" className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b p-4"><div><h2 id="barcode-title" className="font-semibold">مسح الباركود</h2><p className="mt-1 text-xs text-stone-500">وجّه كاميرا الجهاز إلى رمز المنتج</p></div><button type="button" aria-label="إغلاق الكاميرا" onClick={() => { stopCamera(); setOpen(false); }} className="rounded-full p-2 hover:bg-stone-100"><X className="h-5 w-5"/></button></header>
        <div className="grid gap-4 p-4"><div className="relative aspect-video overflow-hidden rounded-xl bg-black"><video ref={video} className="h-full w-full object-cover" muted playsInline aria-label="عرض الكاميرا لمسح الباركود"/><div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-20 -translate-y-1/2 rounded-xl border-2 border-[#e8c638] shadow-[0_0_0_999px_rgba(0,0,0,.25)]"/></div>
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-stone-500">يدعم EAN وUPC وCode 39/128 وQR عند دعم المتصفح.</p>{torchAvailable && <button type="button" onClick={() => void toggleTorch()} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"><Flashlight className="h-4 w-4"/>{torchOn ? 'إيقاف الفلاش' : 'تشغيل الفلاش'}</button>}</div>
          <button type="button" onClick={() => { stopCamera(); setOpen(false); }} className="w-full rounded-xl bg-stone-100 px-4 py-3 text-sm font-medium">إغلاق</button>
        </div>
      </section>
    </div>}
  </>;
}

export function ProductBarcodeField({ initialValue = '' }: { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return <div className="grid gap-2 text-sm"><span>الباركود</span><div className="flex gap-2"><input name="barcode" value={value} onChange={(event) => setValue(event.target.value)} maxLength={100} className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-3"/><BarcodeScanner compact onDetected={setValue}/></div></div>;
}
