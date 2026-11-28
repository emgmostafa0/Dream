import { PageFrame } from '@/components/site';

export default function ReturnsPage() {
  return <PageFrame title="سياسة المرتجعات" description="معلومات معالجة الإرجاع للطلبات التجارية."><div className="max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 text-sm leading-7 text-stone-600"><p>يتم تسجيل المرتجعات ومراجعتها من فريق DREAM وفق حالة الطلب وسياسة التوريد المتفق عليها مع التاجر.</p><p className="mt-3">لا يحتوي مخطط قاعدة البيانات الحالي على جدول أو إجراء لتسجيل المرتجعات. تواصل مع فريق الدعم لبدء مراجعة حالة، ولا تعتبر هذه الصفحة تأكيداً لقبول الإرجاع.</p><a href="/contact" className="mt-5 inline-block text-[#8b7010] underline">التواصل مع الدعم</a></div></PageFrame>;
}
