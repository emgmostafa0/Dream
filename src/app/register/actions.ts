'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type RegistrationState = { status: 'idle' | 'success' | 'error'; message: string };

const registrationSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(10).max(72).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
  confirm_password: z.string(),
  consent: z.literal('on'),
  website: z.string().max(0).optional(),
}).refine((values) => values.password === values.confirm_password, {
  path: ['confirm_password'],
});

export async function submitBusinessRegistration(_previous: RegistrationState, formData: FormData): Promise<RegistrationState> {
  const parsed = registrationSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { status: 'error', message: 'راجع البيانات، واستخدم كلمة مرور من 10 أحرف على الأقل تحتوي على أحرف كبيرة وصغيرة ورقم.' };
  }
  if (parsed.data.website) return { status: 'success', message: 'تعذر معالجة الطلب.' };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { status: 'error', message: 'تعذر الاتصال بخدمة التسجيل. حاول مرة أخرى لاحقًا.' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return { status: 'error', message: 'إعداد عنوان الموقع غير مكتمل. يرجى المحاولة لاحقًا.' };

  const { full_name, email, password } = parsed.data;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL('/auth/callback?next=/account', siteUrl).toString(),
      data: { full_name },
    },
  });

  if (error) {
    const message = error.code === 'weak_password'
      ? 'كلمة المرور لا تحقق متطلبات الأمان. استخدم 10 أحرف على الأقل مع أحرف كبيرة وصغيرة ورقم.'
      : error.code === 'email_address_invalid'
        ? 'تحقق من صحة عنوان البريد الإلكتروني.'
        : error.code === 'signup_disabled'
          ? 'التسجيل متوقف مؤقتًا. حاول مرة أخرى لاحقًا.'
          : 'تعذر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.';
    return { status: 'error', message };
  }
  if (!data.user) return { status: 'error', message: 'تعذر إنشاء الحساب. حاول مرة أخرى لاحقًا.' };

  if (data.user.identities?.length === 0) {
    return {
      status: 'success',
      message: 'إذا لم يكن لديك حساب بهذا البريد، ستصلك رسالة لتأكيده. إن كان لديك حساب، سجّل الدخول أو استخدم «نسيت كلمة المرور؟».',
    };
  }

  if (data.session) redirect('/account?created=1');

  return {
    status: 'success',
    message: 'تم إنشاء الحساب. افتح رسالة التأكيد التي أرسلناها إلى بريدك لإكمال تسجيل الدخول.',
  };
}
