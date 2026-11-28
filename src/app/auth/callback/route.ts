import type { EmailOtpType } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { saveBusinessRegistration } from '@/lib/business-registration';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.redirect(new URL('/account?error=oauth', request.url));

  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const otpType = searchParams.get('type');
  const next = searchParams.get('next');
  const safeNext = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/account';
  if (searchParams.has('error')) {
    const errorUrl = safeNext.startsWith('/register') ? '/register?error=oauth' : '/account?error=oauth';
    return NextResponse.redirect(new URL(errorUrl, request.url));
  }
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

  const { data: profile } = await supabase.from('profiles').select('id,role').eq('id', user.id).maybeSingle();
  if (!profile) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NextResponse.redirect(new URL('/account?error=profile', request.url));
    const metadataName = user.user_metadata?.full_name ?? user.user_metadata?.name;
    const { error: profileError } = await admin.from('profiles').upsert({
      id: user.id,
      full_name: typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim().slice(0, 120) : (user.email?.split('@')[0] ?? 'Customer'),
      role: 'customer',
    }, { onConflict: 'id', ignoreDuplicates: true });
    if (profileError) return NextResponse.redirect(new URL('/account?error=profile', request.url));
  }

  if (user.user_metadata?.business_name) {
    const saved = await saveBusinessRegistration(supabase, user);
    if (!saved.ok) return NextResponse.redirect(new URL('/register?error=save', request.url));
  }

  if (safeNext !== '/account') return NextResponse.redirect(new URL(safeNext, request.url));
  const { data: finalProfile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (finalProfile?.role === 'super_admin' || finalProfile?.role === 'owner' || finalProfile?.role === 'admin') return NextResponse.redirect(new URL('/admin', request.url));
  return NextResponse.redirect(new URL('/account?confirmed=1', request.url));
}
