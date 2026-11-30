import { PageFrame } from '@/components/site';

const items = [
  ['من يمكنه الشراء عبر DREAM؟', 'يمكنك إنشاء حساب وتسجيل الدخول مباشرة، ثم استكمال بيانات النشاط والتوصيل عند تقديم الطلب.'],
  ['أين أرى سعر المنتج؟', 'يظهر سعر واحد بجانب كل منتج في الكتالوج، ويُستخدم السعر نفسه عند إنشاء الطلب.'],
  ['هل أحتاج إلى موافقة إدارية لاستخدام الحساب؟', 'لا. يمكنك استخدام حسابك بعد إتمام التسجيل وتأكيد البريد إذا طلبت إعدادات المصادقة ذلك.'],
  ['كيف أتابع طلبي؟', 'سجّل الدخول وافتح صفحة طلباتي لمتابعة حالة الطلب.'],
];

export default function FAQPage() {
  return <PageFrame title="الأسئلة الشائعة" description="معلومات تساعدك على بدء التعامل التجاري مع DREAM."><div className="grid gap-3">{items.map(([question, answer]) => <details key={question} className="group rounded-2xl border border-stone-200 bg-white p-5"><summary className="cursor-pointer list-none font-semibold marker:hidden">{question}<span className="float-left text-[#9b7d15]">+</span></summary><p className="mt-3 text-sm leading-6 text-stone-500">{answer}</p></details>)}</div></PageFrame>;
}
