import { EmptyState, PageFrame } from '@/components/site';
export default function OrdersPage() { return <PageFrame title="متابعة الطلبات" description="تابع حالة تجهيز وشحن طلبات الجملة الخاصة بحسابك."><EmptyState title="سجل الطلبات غير متاح دون تسجيل الدخول" detail="سجل الدخول بعد إعداد Supabase Auth وربط قاعدة البيانات لمشاهدة الطلبات الفعلية."/></PageFrame>; }
