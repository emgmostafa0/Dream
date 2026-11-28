import Link from 'next/link';
import { PageFrame } from '@/components/site';
import { RecoveryForm } from '@/app/account/recovery-form';

export default function ForgotPasswordPage() {
  return <PageFrame title="استعادة كلمة المرور" description="أرسل رابط استعادة إلى بريد حسابك."><RecoveryForm mode="request" /><p className="mt-4 text-center text-sm"><Link className="text-[#8b7010] underline" href="/account">العودة لتسجيل الدخول</Link></p></PageFrame>;
}
