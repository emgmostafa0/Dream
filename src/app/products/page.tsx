import { EmptyState, PageFrame } from '@/components/site';
import { Search } from 'lucide-react';

export default function ProductsPage() {
  return <PageFrame title="كتالوج المنتجات" description="منتجات DREAM التجارية المتاحة لتجار الجملة والموزعين."><div className="mb-5 flex max-w-xl items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-stone-400"><Search className="h-4 w-4"/><span className="text-sm">ابحث بالاسم أو رقم المنتج...</span></div><EmptyState title="سيظهر الكتالوج بعد ربط قاعدة البيانات" detail="لا توجد منتجات منشورة حاليًا. أضف المنتجات والمخزون وقوائم الأسعار إلى قاعدة DREAM ليتم عرض البيانات التجارية المعتمدة هنا."/></PageFrame>;
}
