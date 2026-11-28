import { redirect } from 'next/navigation';

export const instant = false;

export default async function LoginAlias({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = '' } = await searchParams;
  redirect(`/account${next.startsWith('/') && !next.startsWith('//') ? `?next=${encodeURIComponent(next)}` : ''}`);
}
