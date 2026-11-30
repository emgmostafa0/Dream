import Link from 'next/link';
import { PageFrame, EmptyState } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { storefrontImageUrl } from '@/lib/storefront/images';
import { CategoryDeleteButton } from '@/components/admin/category-delete-button';
import Image from 'next/image';

export const instant = false;

export default async function AdminCategoriesPage({ searchParams }: { searchParams: Promise<{ q?: string; active?: string; order?: string }> }) {
  const filters = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="الأقسام" description="إدارة الأقسام"><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="الأقسام" description="إدارة الأقسام"><EmptyState title="سجل الدخول" detail="يتطلب عرض الأقسام الإدارية جلسة موظف."/></PageFrame>;
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin', 'owner', 'admin'].includes(profile.role)) return <PageFrame title="الأقسام" description="إدارة الأقسام"><EmptyState title="لا تملك صلاحية إدارة الأقسام" detail="هذه الوحدة متاحة لمدير النظام أو الإدارة."/></PageFrame>;
  let query = supabase.from('categories').select('id,name,name_en,active,parent_id,sort_order,image_path').order(filters.order === 'name' ? 'name' : 'sort_order').limit(300);
  if (filters.q?.trim()) { const term = filters.q.trim().slice(0, 80).replace(/[%,()]/g, ' '); query = query.or(`name.ilike.%${term}%,name_en.ilike.%${term}%`); }
  if (filters.active === 'yes') query = query.eq('active', true);
  if (filters.active === 'no') query = query.eq('active', false);
  const [{ data: categories, error }, { data: products }] = await Promise.all([query, supabase.from('products').select('category_id')]);
  if (error) return <PageFrame title="الأقسام" description="إدارة الأقسام"><EmptyState title="تعذر تحميل الأقسام" detail="تحقق من صلاحيات القراءة ومخطط categories."/></PageFrame>;
  const counts = new Map<string, number>(); for (const product of products ?? []) if (product.category_id) counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1);
  const names = new Map((categories ?? []).map((row) => [row.id, row.name]));
  return <PageFrame title="إدارة الأقسام" description="إدارة أسماء الأقسام وصورها وترتيبها والعلاقات بالمنتجات والأقسام الفرعية.">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><form className="flex flex-wrap gap-2"><input name="q" defaultValue={filters.q} placeholder="ابحث باسم القسم" className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm"/><select name="active" defaultValue={filters.active ?? ''} className="rounded-xl border bg-white px-3 py-2 text-sm"><option value="">كل الحالات</option><option value="yes">نشط</option><option value="no">متوقف</option></select><select name="order" defaultValue={filters.order ?? ''} className="rounded-xl border bg-white px-3 py-2 text-sm"><option value="">الترتيب اليدوي</option><option value="name">الاسم</option></select><button className="rounded-xl bg-stone-900 px-4 py-2 text-sm text-white">تصفية</button></form><Link href="/admin/categories/new" className="rounded-full bg-[#e8c638] px-5 py-3 text-sm font-semibold">إضافة قسم</Link></div>
    {categories?.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-3 py-3">القسم</th><th className="px-3 py-3">القسم الرئيسي</th><th className="px-3 py-3">المنتجات</th><th className="px-3 py-3">الأقسام الفرعية</th><th className="px-3 py-3">الحالة</th><th className="px-3 py-3">الترتيب</th><th className="px-3 py-3">إجراءات</th></tr></thead><tbody>{categories.map((category) => { const image = storefrontImageUrl(category.image_path ?? ''); const children = categories.filter((row) => row.parent_id === category.id); return <tr key={category.id} className="border-t border-stone-100"><td className="px-3 py-3"><Link href={`/admin/categories/${category.id}`} className="inline-flex items-center gap-2 font-medium text-[#80680d] underline">{image && <Image src={image} alt="" width={36} height={36} unoptimized className="h-9 w-9 rounded object-cover"/>}{category.name}{category.name_en ? <span className="text-xs text-stone-400">{category.name_en}</span> : null}</Link></td><td className="px-3 py-3">{category.parent_id ? names.get(category.parent_id) ?? '—' : '—'}</td><td className="px-3 py-3">{counts.get(category.id) ?? 0}</td><td className="px-3 py-3">{children.length}</td><td className="px-3 py-3">{category.active ? 'نشط' : 'متوقف'}</td><td className="px-3 py-3">{category.sort_order}</td><td className="px-3 py-3"><CategoryDeleteButton categoryId={category.id} choices={(categories ?? []).map((row) => ({ id: row.id, name: row.name }))}/></td></tr>; })}</tbody></table></div> : <EmptyState title="لا توجد أقسام مطابقة" detail="أضف قسمًا أو غيّر عوامل البحث."/>}
  </PageFrame>;
}
