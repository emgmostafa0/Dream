import type { EmailOtpType } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveBusinessRegistration } from '@/lib/business-registration';

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.redirect(new URL('/register?error=confirmation', request.url));

  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const otpType = searchParams.get('type');
  let authError: Error | null = null;

  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code);
    authError = result.error;
  } else if (tokenHash && (otpType === 'email' || otpType === 'signup' || otpType === 'recovery')) {
    const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType as EmailOtpType });
    authError = result.error;
  } else {
    return NextResponse.redirect(new URL('/register?error=confirmation', request.url));
  }

  if (authError) return NextResponse.redirect(new URL('/register?error=confirmation', request.url));

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return NextResponse.redirect(new URL('/register?error=confirmation', request.url));

  if (user.user_metadata?.business_name) {
    const saved = await saveBusinessRegistration(supabase, user);
    if (!saved.ok) return NextResponse.redirect(new URL('/register?error=save', request.url));
  }

  const next = searchParams.get('next');
  if (next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\')) return NextResponse.redirect(new URL(next, request.url));
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role === 'super_admin' || profile?.role === 'owner' || profile?.role === 'admin') return NextResponse.redirect(new URL('/admin', request.url));
  return NextResponse.redirect(new URL('/account?confirmed=1', request.url));
}
