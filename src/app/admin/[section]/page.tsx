import { notFound } from 'next/navigation';
import { EmptyState, PageFrame } from '@/components/site';
const sections: Record<string,{title:string;detail:string}> = {
  products:{title:'المنتجات والمخزون',detail:'سيتم عرض الكتالوج وحركات المخزون هنا عند ربط قاعدة البيانات وإضافة الصلاحيات.'},
  orders:{title:'طلبات الجملة',detail:'سيتم عرض الطلبات الفعلية بعد تفعيل قاعدة البيانات والمصادقة.'},
  customers:{title:'حسابات التجار',detail:'ستظهر طلبات اعتماد التجار بعد إعداد Supabase Auth.'},
  payments:{title:'المدفوعات',detail:'ستظهر المدفوعات وإيصالات التحويل بعد إعداد Supabase Storage والمراجعة المالية.'},
};
export function generateStaticParams() { return Object.keys(sections).map((section) => ({ section })); }
export default async function AdminSection({params}:{params:Promise<{section:string}>}) {
  const {section}=await params; const data=sections[section]; if(!data) notFound();
  return <PageFrame title={data.title} description="وحدة الإدارة تتطلب حساب موظف وصلاحية مخصصة."><EmptyState title="لا توجد سجلات معروضة" detail={data.detail}/></PageFrame>;
}
