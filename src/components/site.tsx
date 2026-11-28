import { ChevronLeft } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/site-chrome';
import { PageNavigation } from '@/components/page-navigation';

export function PageFrame({title,description,children}:{title:string;description:string;children:React.ReactNode}) {
  return <main dir="rtl" className="min-h-screen bg-[#faf9f6]"><SiteHeader/><section className="mx-auto min-h-[65vh] max-w-6xl px-5 py-10 pb-28 sm:py-14"><PageNavigation/><h1 className="text-3xl font-semibold">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-7 text-stone-500">{description}</p><div className="mt-8">{children}</div></section><SiteFooter/></main>;
}

export function EmptyState({title,detail}:{title:string;detail:string}) {
  return <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f7f2df] text-[#9b7d15]"><ChevronLeft className="h-5 w-5"/></div><h2 className="mt-4 font-semibold">{title}</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-stone-500">{detail}</p></div>;
}
