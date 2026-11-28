'use client';

import Image from 'next/image';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

function isInstalledSnapshot() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function subscribeToInstalled(onChange: () => void) {
  const displayMode = window.matchMedia('(display-mode: standalone)');
  displayMode.addEventListener('change', onChange);
  window.addEventListener('appinstalled', onChange);
  return () => {
    displayMode.removeEventListener('change', onChange);
    window.removeEventListener('appinstalled', onChange);
  };
}

function subscribeToHydration(onChange: () => void) {
  const timer = window.setTimeout(onChange, 0);
  return () => window.clearTimeout(timer);
}

export function InstallAppPrompt() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [isClosed, setIsClosed] = useState(false);
  const [help, setHelp] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const installed = useSyncExternalStore(subscribeToInstalled, isInstalledSnapshot, () => false);

  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);

    const capturePrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
      setHelp(false);
    };
    const markInstalled = () => {
      setPromptEvent(null);
      setAccepted(false);
      setHelp(false);
    };
    window.addEventListener('beforeinstallprompt', capturePrompt);
    window.addEventListener('appinstalled', markInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', capturePrompt);
      window.removeEventListener('appinstalled', markInstalled);
    };
  }, []);

  async function startInstall() {
    setHelp(false);
    if (!promptEvent) {
      setHelp(true);
      return;
    }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    if (choice.outcome === 'accepted') setAccepted(true);
    else setHelp(true);
  }

  if (!hydrated || installed || accepted || isClosed) return null;

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#100f0c]/80 p-4 backdrop-blur-sm" role="presentation">
    <section role="dialog" aria-modal="true" aria-labelledby="install-title" className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-[#e8c638]/25 bg-[#191813] px-7 pb-7 pt-8 text-center text-white shadow-2xl shadow-black/40">
      <button type="button" aria-label="متابعة إلى الموقع" onClick={() => setIsClosed(true)} className="absolute left-4 top-4 rounded-full p-2 text-stone-400 transition hover:bg-white/10 hover:text-white"><X className="h-5 w-5"/></button>
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#e8c638]/10 blur-3xl"/>
      <p className="relative text-[10px] font-medium tracking-[.28em] text-[#e8c638]">DREAM · WHOLESALE</p>
      <button type="button" onClick={startInstall} aria-label="اضغط لتثبيت تطبيق DREAM" className="group relative mx-auto mt-5 flex h-48 w-48 items-center justify-center overflow-hidden rounded-[1.75rem] border border-[#e8c638]/20 bg-[#11100c] p-3 shadow-[0_15px_50px_rgba(232,198,56,.12)] transition duration-300 hover:scale-[1.03] hover:border-[#e8c638]/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8c638]">
        <Image src="/dream-logo.png" alt="شعار DREAM — اضغط لتثبيت التطبيق" width={592} height={394} priority className="h-full w-full object-contain transition duration-300 group-hover:scale-105"/>
      </button>
      <h1 id="install-title" className="relative mt-5 text-xl font-semibold">تطبيق DREAM بين يديك</h1>
      <p className="relative mt-2 text-sm leading-6 text-stone-300">اضغط على الشعار لإضافة التطبيق إلى جهازك والعودة إليه بسهولة.</p>
      {help && <p role="status" className="relative mt-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs leading-5 text-[#f2dc86]">من قائمة المشاركة في المتصفح اختر «إضافة إلى الشاشة الرئيسية» لتثبيت DREAM.</p>}
      <p className="relative mt-4 text-[10px] text-stone-500">يمكنك إغلاق النافذة للمتابعة. ستظهر مرة أخرى عند فتح الموقع ما دام التطبيق غير مثبت.</p>
    </section>
  </div>;
}
