import Link from 'next/link';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;

export default async function CategoriesPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الأقسام" description="تصفح أقسام DREAM."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعدادات Supabase المحلية." /></PageFrame>;
  const { data, error } = await supabase.from('categories').select('id,name,slug').eq('active', true).order('name');
  return <PageFrame title="الأقسام" description="الأقسام المنشورة من قاعدة DREAM.">{error ? <EmptyState title="تعذر تحميل الأقسام" detail="تعذرت قراءة الأقسام. راجع إعدادات Data API وسياسة RLS." /> : data?.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.map((category) => <Link key={category.id} href={`/categories/${encodeURIComponent(category.slug)}`} className="rounded-2xl border border-stone-200 bg-white p-5 font-semibold hover:border-[#d8bc53]">{category.name}<span className="mt-2 block text-xs font-normal text-stone-500">تصفح المنتجات</span></Link>)}</div> : <EmptyState title="لا توجد أقسام نشطة" detail="اتصلت الصفحة بقاعدة البيانات ولم تجد أقسام منشورة." />}</PageFrame>;
}
