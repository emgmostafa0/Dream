'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { storefrontImageUrl } from '@/lib/storefront/images';

type Slide = { id: string; storage_path: string; mobile_storage_path: string | null; title: string | null; description: string | null; href: string | null };

export function StorefrontBannerSlider({ slides }: { slides: Slide[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const pointerStart = useRef<number | null>(null);
  const swiped = useRef(false);
  const count = slides.length;
  const goTo = useCallback((index: number) => setActive((index + count) % count), [count]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.1 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotionPreference = () => setReducedMotion(query.matches);
    const updatePageVisibility = () => setPageVisible(document.visibilityState === 'visible');
    updateMotionPreference();
    updatePageVisibility();
    query.addEventListener('change', updateMotionPreference);
    document.addEventListener('visibilitychange', updatePageVisibility);
    return () => { query.removeEventListener('change', updateMotionPreference); document.removeEventListener('visibilitychange', updatePageVisibility); };
  }, []);

  useEffect(() => {
    if (count < 2 || paused || !visible || !pageVisible || reducedMotion) return;
    const advance = () => setActive((current) => (current + 1) % count);
    const timer = window.setInterval(advance, 4500);
    return () => window.clearInterval(timer);
  }, [active, count, pageVisible, paused, reducedMotion, visible]);

  if (!count) return null;
  const renderSlide = (slide: Slide, index: number) => {
    const desktopSrc = storefrontImageUrl(slide.storage_path);
    const mobileSrc = slide.mobile_storage_path ? storefrontImageUrl(slide.mobile_storage_path) : null;
    if (!desktopSrc) return null;
    const image = <>
      {mobileSrc && <Image src={mobileSrc} alt={slide.title ?? ''} fill unoptimized priority={index === 0} sizes="100vw" className="object-contain sm:hidden"/>}
      <Image src={desktopSrc} alt={slide.title ?? ''} fill unoptimized priority={index === 0 && !mobileSrc} sizes="100vw" className={mobileSrc ? 'object-contain hidden sm:block' : 'object-contain'}/>
      {(slide.title || slide.description) && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-4 pt-12 text-white sm:px-8"><strong className="block text-base sm:text-xl">{slide.title}</strong>{slide.description && <span className="mt-1 block text-sm">{slide.description}</span>}</span>}
    </>;
    return slide.href ? <Link href={slide.href} aria-label={slide.title || slide.description || 'عرض البنر'} className="absolute inset-0 block">{image}</Link> : <div className="absolute inset-0">{image}</div>;
  };

  return <section
    ref={sectionRef}
    aria-label="عروض DREAM"
    aria-roledescription="عارض صور"
    className="mx-auto max-w-[1440px] touch-pan-y select-none px-3 pt-4 sm:px-4 sm:pt-5 lg:px-7"
    onMouseEnter={() => setPaused(true)}
    onMouseLeave={() => setPaused(false)}
    onPointerDown={(event) => { pointerStart.current = event.clientX; swiped.current = false; }}
    onPointerUp={(event) => {
      if (pointerStart.current === null) return;
      const delta = event.clientX - pointerStart.current;
      pointerStart.current = null;
      if (Math.abs(delta) > 45 && count > 1) { swiped.current = true; goTo(active + (delta > 0 ? -1 : 1)); }
    }}
    onPointerCancel={() => { pointerStart.current = null; }}
    onClickCapture={(event) => { if (swiped.current) { event.preventDefault(); event.stopPropagation(); swiped.current = false; } }}
  >
    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-stone-200 sm:aspect-[16/6] sm:rounded-3xl" aria-live="off">
      {slides.map((slide, index) => <div key={slide.id} aria-hidden={index !== active} className={`absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${index === active ? 'z-10 opacity-100' : 'pointer-events-none opacity-0'}`}>{renderSlide(slide, index)}</div>)}
      {count > 1 && <>
        <button type="button" aria-label="البنر السابق" onClick={() => goTo(active - 1)} className="absolute right-4 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-2xl text-white hover:bg-black/65 sm:flex">›</button>
        <button type="button" aria-label="البنر التالي" onClick={() => goTo(active + 1)} className="absolute left-4 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-2xl text-white hover:bg-black/65 sm:flex">‹</button>
      </>}
    </div>
    {count > 1 && <div className="mt-3 flex items-center justify-center gap-2" role="group" aria-label="اختيار البنر">{slides.map((slide, index) => <button key={slide.id} type="button" aria-label={'الانتقال إلى الصورة ' + (index + 1) + ' من ' + count} aria-current={index === active ? 'true' : undefined} onClick={() => goTo(index)} className={index === active ? 'h-2.5 w-7 rounded-full bg-[#9a7a0e] transition-all' : 'h-2.5 w-2.5 rounded-full bg-stone-300 transition-all hover:bg-stone-400'} />)}</div>}
  </section>;
}
