import Image from 'next/image';
import Link from 'next/link';
import { PackageSearch } from 'lucide-react';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { storefrontImageUrl } from '@/lib/storefront/images';

export const instant = false;

export default async function CategoriesPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الأقسام" description="تصفح أقسام DREAM."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعدادات Supabase المحلية." /></PageFrame>;
  const { data, error } = await supabase.from('categories').select('id,name,name_en,slug,parent_id,image_path,sort_order').eq('active', true).order('sort_order').order('name');
  const roots = data?.filter((category) => !category.parent_id) ?? [];
  return <PageFrame title="الأقسام" description="الأقسام النشطة المنشورة من قاعدة DREAM.">{error ? <EmptyState title="تعذر تحميل الأقسام" detail="تعذرت قراءة الأقسام. راجع إعدادات Data API وسياسة RLS." /> : roots.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{roots.map((category) => { const image = storefrontImageUrl(category.image_path ?? ''); const children = data?.filter((child) => child.parent_id === category.id) ?? []; return <article key={category.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white"><Link href={`/categories/${encodeURIComponent(category.slug)}`} className="relative block aspect-[16/8] bg-[#f8f5e9]">{image ? <Image src={image} alt={category.name} fill unoptimized sizes="(max-width: 640px) 100vw, 33vw" className="object-cover"/> : <div className="flex h-full items-center justify-center text-[#9b7d15]"><PackageSearch className="h-10 w-10"/></div>}<span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-4 pb-3 pt-10 font-semibold text-white">{category.name}</span></Link><div className="p-4">{category.name_en && <p className="text-xs text-stone-500" dir="ltr">{category.name_en}</p>}{children.length ? <div className="mt-3 flex flex-wrap gap-2">{children.map((child) => <Link key={child.id} href={`/categories/${encodeURIComponent(child.slug)}`} className="rounded-full bg-stone-100 px-3 py-1.5 text-xs text-stone-700 hover:bg-[#f8f1cf]">{child.name}</Link>)}</div> : <p className="mt-3 text-xs text-stone-500">تصفح المنتجات</p>}</div></article>; })}</div> : <EmptyState title="لا توجد أقسام نشطة" detail="لم يتم نشر أقسام في المتجر بعد." />}</PageFrame>;
}
