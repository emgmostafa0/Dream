'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, BadgeCheck, Cable, Headphones, ShoppingBag, Smartphone, Sparkles, Zap } from 'lucide-react';

const VISIT_KEY = 'dream-storefront-welcome-dismissed-v1';
const VISIT_EVENT = 'dream-storefront-welcome-change';
const subscribeToVisit = (notify: () => void) => { window.addEventListener(VISIT_EVENT, notify); return () => window.removeEventListener(VISIT_EVENT, notify); };
const hasDismissedVisit = () => { try { return sessionStorage.getItem(VISIT_KEY) === '1'; } catch { return false; } };
const serverVisitSnapshot = () => false;

export function StorefrontWelcome() {
  const [leaving, setLeaving] = useState(false);
  const [dismissedInMemory, setDismissedInMemory] = useState(false);
  const dismissed = useSyncExternalStore(subscribeToVisit, hasDismissedVisit, serverVisitSnapshot);
  const visible = (!dismissed && !dismissedInMemory) || leaving;
  const startButton = useRef<HTMLButtonElement>(null);

  function rememberVisit() {
    setDismissedInMemory(true);
    try { sessionStorage.setItem(VISIT_KEY, '1'); } catch { /* The in-memory transition still works. */ }
    window.dispatchEvent(new Event(VISIT_EVENT));
  }

  useEffect(() => {
    if (visible) startButton.current?.focus();
    else document.getElementById('dream-storefront-main')?.focus({ preventScroll: true });
  }, [visible]);

  useEffect(() => {
    const content = document.getElementById('dream-storefront-content');
    content?.toggleAttribute('inert', visible);
    return () => content?.removeAttribute('inert');
  }, [visible]);

  function startShopping() {
    rememberVisit();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    setLeaving(true);
  }

  if (!visible) return null;

  return <div onTransitionEnd={(event) => { if (event.target === event.currentTarget && leaving) setLeaving(false); }} className={`dream-welcome-backdrop fixed inset-0 z-[100] overflow-y-auto bg-[#f5f4ef] p-2 sm:p-4 ${leaving ? 'dream-welcome-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dream-welcome-title">
    <section dir="ltr" className="dream-welcome-panel mx-auto grid min-h-[calc(100dvh-16px)] max-w-[1600px] overflow-hidden rounded-[1.75rem] border border-black/5 bg-[#17160f] text-white shadow-lg sm:min-h-[calc(100dvh-32px)] lg:grid-cols-[.9fr_1.35fr]">
      <div className="dream-welcome-brand order-2 relative flex min-h-[210px] items-center justify-center overflow-hidden border-t border-white/10 p-7 sm:min-h-[270px] lg:order-1 lg:border-r lg:border-t-0 lg:p-10">
        <div aria-hidden="true" className="absolute inset-6 rounded-[2rem] border border-[#e8c638]/20"/>
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(232,198,56,.13),transparent_58%)]"/>
        <Image src="/dream-logo.png" alt="شعار DREAM" width={560} height={380} priority className="relative h-auto max-h-[260px] w-full max-w-[360px] object-contain sm:max-h-[320px]"/>
        <span className="absolute bottom-8 text-[10px] tracking-[.34em] text-[#d8bc53]">DREAM · WHOLESALE PARTNER</span>
        <div aria-hidden="true" className="absolute left-10 top-10 hidden h-10 w-10 items-center justify-center rounded-full border border-[#e8c638]/20 bg-black/20 text-[#e8c638] lg:flex"><Smartphone className="h-5 w-5"/></div>
        <div aria-hidden="true" className="absolute bottom-16 right-12 hidden h-10 w-10 items-center justify-center rounded-full border border-[#e8c638]/20 bg-black/20 text-[#e8c638] lg:flex"><Headphones className="h-5 w-5"/></div>
      </div>

      <div dir="rtl" className="dream-welcome-copy order-1 relative flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12 lg:order-2 lg:px-[clamp(2rem,7vw,7rem)]">
        <div aria-hidden="true" className="absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#e8c638]/10 blur-3xl"/>
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#e8c638]/35 bg-[#e8c638]/10 px-4 py-2 text-xs font-medium text-[#f2d45c]"><BadgeCheck className="h-4 w-4"/> وجهتك للتسوق والتجارة</p>
          <h1 id="dream-welcome-title" className="dream-welcome-text mt-6 max-w-3xl text-3xl leading-[1.35] font-bold sm:text-4xl lg:text-5xl">كل ما تحتاجه لعالم إكسسوارات المحمول <span className="text-[#e8c638]">في مكان واحد</span></h1>
          <p className="dream-welcome-text mt-5 max-w-2xl text-sm leading-8 text-stone-300 sm:text-base">اكتشف تشكيلة متنوعة من إكسسوارات الهواتف المحمولة، من الشواحن والكابلات والسماعات إلى أحدث مستلزمات الموبايل. تسوّق بسهولة، واكتشف العروض والمنتجات الجديدة، واجعل DREAM وجهتك للبيع والشراء.</p>

          <div className="mt-6 grid gap-3 text-sm text-stone-200 sm:grid-cols-2">
            <p className="flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-[#e8c638]"/> اكتشف أحدث المنتجات</p>
            <p className="flex items-center gap-2"><Cable className="h-4 w-4 shrink-0 text-[#e8c638]"/> خيارات متنوعة لاحتياجاتك</p>
            <p className="flex items-center gap-2"><Zap className="h-4 w-4 shrink-0 text-[#e8c638]"/> عروض وفرص تسوق مميزة</p>
            <p className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 shrink-0 text-[#e8c638]"/> تجربة تسوق سهلة وسريعة</p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button ref={startButton} type="button" onClick={startShopping} className="dream-welcome-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-[#e8c638] px-7 py-3.5 text-sm font-bold text-[#17160f] shadow-[0_8px_24px_rgba(232,198,56,.16)] transition hover:-translate-y-0.5 hover:bg-[#f0d34e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f2d45c]">ابدأ التسوق الآن <ArrowLeft className="h-4 w-4"/></button>
            <a href="/register" onClick={rememberVisit} className="inline-flex min-h-14 items-center rounded-full border border-white/25 px-6 py-3 text-sm transition hover:border-[#e8c638]/60 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">التسجيل كتاجر</a>
          </div>
          <p className="mt-5 text-xs text-stone-400">تصفح المنتجات والأقسام بحرية، ويمكنك إنشاء حساب لاحقًا عند الحاجة.</p>
        </div>
      </div>
    </section>
  </div>;
}
