import Link from 'next/link';
import { ArrowLeft, Boxes, ClipboardList, CreditCard, Users } from 'lucide-react';
import { PageFrame } from '@/components/site';

const modules = [
  [Boxes,'المنتجات والمخزون','الكتالوج والحركات المخزنية','/admin/products'],
  [ClipboardList,'طلبات الجملة','حالات الطلب ومراجعته','/admin/orders'],
  [Users,'حسابات التجار','مراجعة طلبات الاعتماد','/admin/customers'],
  [CreditCard,'المدفوعات','مراجعة التحويلات والإيصالات','/admin/payments'],
] as const;
export default function AdminPage() { return <PageFrame title="إدارة DREAM" description="نظرة عامة على وحدات نظام الإدارة. الوصول الفعلي يتطلب تسجيل موظف وتطبيق صلاحيات قاعدة البيانات."><div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">لوحة الإدارة هنا واجهة تأسيسية. لا توجد جلسة مدير أو بيانات تشغيلية مرتبطة حتى الآن؛ لا تعرض هذه الصفحة مؤشرات أو سجلات وهمية.</div><div className="grid gap-4 sm:grid-cols-2">{modules.map(([Icon,title,detail,href])=><Link href={href} key={title} className="group rounded-2xl border border-stone-200 bg-white p-5 transition hover:border-[#d8bc53]"><span className="inline-flex rounded-xl bg-[#f7f2df] p-3 text-[#9b7d15]"><Icon className="h-5 w-5"/></span><h2 className="mt-4 font-semibold">{title}</h2><p className="mt-1 text-sm text-stone-500">{detail}</p><span className="mt-4 inline-flex items-center text-xs text-[#8b7010]">فتح الوحدة <ArrowLeft className="mr-1 h-4 w-4"/></span></Link>)}</div></PageFrame>; }
