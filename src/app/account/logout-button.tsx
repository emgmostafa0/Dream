'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';

export function LogoutButton() {
  const router = useRouter();
  const [error, setError] = useState('');
  const { signOut } = useAuth();
  async function logout() {
    const { error: signOutError } = await signOut();
    if (signOutError) setError('تعذر إنهاء الجلسة. حاول مرة أخرى.');
    else router.push('/account');
  }
  return <div className="mt-6"><button onClick={logout} className="rounded-full border border-stone-300 px-5 py-2 text-sm">تسجيل الخروج</button>{error && <p role="status" className="mt-2 text-xs text-rose-700">{error}</p>}</div>;
}
