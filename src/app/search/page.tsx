import { redirect } from 'next/navigation';

export const instant = false;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  redirect(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim().slice(0, 80))}` : ''}`);
}
