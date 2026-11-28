import Link from 'next/link';
import { PageFrame } from '@/components/site';
import { RecoveryForm } from '@/app/account/recovery-form';

export default function ResetPasswordPage() {
  return <PageFrame title="كلمة مرور جديدة" description="استخدم الصفحة بعد فتح رابط الاستعادة المرسل إلى بريدك."><RecoveryForm mode="reset" /><p className="mt-4 text-center text-sm"><Link className="text-[#8b7010] underline" href="/account">العودة لتسجيل الدخول</Link></p></PageFrame>;
}
