'use server';

import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveBusinessRegistration } from '@/lib/business-registration';

export type RegistrationState = { status: 'idle' | 'success' | 'error'; message: string };

const registrationSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  business_name: z.string().trim().min(2).max(160),
  business_type: z.enum(['wholesale', 'wholesale_wholesaler', 'distributor', 'shop']),
  email: z.email().trim().toLowerCase(),
  phone: z.string().trim().min(7).max(24),
  city: z.string().trim().max(100).optional().default(''),
  password: z.string().min(10).max(72),
  confirm_password: z.string(),
  consent: z.literal('on'),
  website: z.string().max(0).optional(),
}).refine((values) => values.password === values.confirm_password, {
  path: ['confirm_password'],
});

export async function submitBusinessRegistration(_previous: RegistrationState, formData: FormData): Promise<RegistrationState> {
  const values = Object.fromEntries(formData.entries());
  const parsed = registrationSchema.safeParse(values);
  if (!parsed.success) return { status: 'error', message: 'راجع البيانات المدخلة، وتأكد من تطابق كلمة المرور والموافقة على سياسة البيع.' };
  if (parsed.data.website) return { status: 'success', message: 'إذا كان البريد صالحًا، ستصلك رسالة لإكمال التسجيل.' };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { status: 'error', message: 'تعذر الاتصال بخدمة التسجيل. تحقق من إعدادات Supabase ثم أعد المحاولة.' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return { status: 'error', message: 'عنوان الموقع غير مضبوط لإرسال رابط تأكيد آمن.' };

  const { full_name, business_name, business_type, email, phone, city, password } = parsed.data;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL('/auth/callback', siteUrl).toString(),
      data: { full_name, business_name, business_type, phone, city },
    },
  });

  // Use the same response for new and existing addresses to avoid account enumeration.
  if (error || !data.user || data.user.identities?.length === 0) {
    return { status: 'success', message: 'إذا أمكن تسجيل هذا البريد، ستصلك رسالة تأكيد. افتحها لإكمال طلب اعتماد نشاطك.' };
  }

  if (data.session) {
    const saved = await saveBusinessRegistration(supabase, data.user);
    if (!saved.ok) return { status: 'error', message: 'تم إنشاء الحساب، لكن تعذر حفظ طلب النشاط. سجل الدخول أو تواصل مع الدعم لإكماله.' };
  }

  return { status: 'success', message: 'أرسلنا رابط تأكيد إلى بريدك. افتحه لإكمال التسجيل وإرسال طلب اعتماد النشاط للمراجعة.' };
}
