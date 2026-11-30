import { redirect } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { StorefrontBannerManager } from '@/components/admin/storefront-banner-manager';

export const instant = false;

export default async function StorefrontAdminPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="واجهة المتجر" description="إدارة بنرات DREAM المنشورة."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/account?next=/admin/storefront');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['super_admin','owner','admin'].includes(profile.role)) return <PageFrame title="واجهة المتجر" description="إدارة بنرات DREAM المنشورة."><EmptyState title="لا تملك صلاحية الإدارة" detail="هذه الصفحة متاحة لمدير النظام ومالك المتجر والإدارة."/></PageFrame>;
  const { data, error } = await supabase.from('storefront_banners').select('id,title,subtitle,active,sort_order,starts_at,ends_at,storefront_banner_images(id,storage_path,mobile_storage_path,title,description,href,active,sort_order)').order('sort_order').order('created_at', { ascending: false });
  return <PageFrame title="واجهة المتجر" description="أنشئ بنرات حقيقية بوقت عرض ورابط داخلي، وفعّلها من لوحة الإدارة.">{error ? <EmptyState title="تعذر تحميل البنرات" detail="تحقق من تطبيق ترحيل storefront_campaigns وصلاحية قراءة بيانات الإدارة."/> : <StorefrontBannerManager initial={data ?? []}/>}</PageFrame>;
}
