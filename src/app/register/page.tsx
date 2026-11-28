import { Building2, LockKeyhole } from 'lucide-react';
import { PageFrame } from '@/components/site';
import { RegistrationForm } from './registration-form';
import { GoogleAuthButton } from '@/components/google-auth-button';

export const instant = false;

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <PageFrame title="طلب اعتماد تاجر" description="أنشئ حسابًا تجاريًا وأكد بريدك الإلكتروني لإرسال نشاطك إلى فريق DREAM للمراجعة."><div className="grid gap-6 lg:grid-cols-[1fr_310px]"><div>{error === 'oauth' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">تعذر تسجيل Google أو أُلغيت العملية. تحقق من إعداد مزود Google وحاول مجددًا.</p>}{error === 'confirmation' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-800">تعذر تأكيد البريد. قد يكون الرابط منتهي الصلاحية أو غير مسموح لهذا العنوان. أعد التسجيل أو راجع إعدادات رابط إعادة التوجيه في Supabase.</p>}{error === 'save' && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-800">تم تأكيد البريد، لكن لم يُحفظ طلب النشاط. سجل الدخول لاحقًا أو تواصل مع الإدارة لإكمال الاعتماد.</p>}<div className="mb-4"><GoogleAuthButton next="/account"/><p className="mt-2 text-center text-xs text-stone-500">حساب Google يتيح تصفح المتجر. لطلب أسعار الجملة، أكمل نموذج النشاط أدناه.</p></div><RegistrationForm/></div><aside className="h-fit rounded-2xl bg-[#17160f] p-5 text-white"><Building2 className="h-6 w-6 text-[#e8c638]"/><h2 className="mt-4 font-semibold">مراجعة قبل تفعيل الأسعار</h2><p className="mt-2 text-sm leading-6 text-stone-300">تأكيد البريد ينشئ الحساب فقط. تراجع إدارة DREAM طلب النشاط وتحدد تصنيفه التجاري قبل إتاحة الأسعار.</p><div className="mt-5 flex gap-2 border-t border-white/10 pt-4 text-xs leading-5 text-stone-400"><LockKeyhole className="h-4 w-4 shrink-0 text-[#e8c638]"/> لا يحصل الحساب الجديد على اعتماد أو أسعار تلقائيًا.</div></aside></div></PageFrame>;
}
