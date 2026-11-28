const bucket = 'product-images';

export function productImageUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || !path) return null;
  const encodedPath = path.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${base}/storage/v1/object/public/${bucket}/${encodedPath}`;
}

export function storefrontImageUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || !path) return null;
  const encodedPath = path.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${base}/storage/v1/object/public/dream-storefront/${encodedPath}`;
}
