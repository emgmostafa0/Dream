import { EmptyState, PageFrame } from '@/components/site';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const instant = false;

export default async function OffersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="العروض التجارية" description="عروض التوريد المتاحة للتجار المعتمدين."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعداد Supabase." /></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="العروض التجارية" description="عروض الأسعار التجارية المرتبطة بحساب التاجر."><EmptyState title="العروض خاصة بالتجار المعتمدين" detail="سجل الدخول بحسابك التجاري المعتمد لعرض قائمة الأسعار المتاحة لك." /></PageFrame>;
  const { data: account, error: accountError } = await supabase.from('business_accounts').select('id,tier_id,status').eq('profile_id', user.id).maybeSingle();
  if (accountError) return <PageFrame title="العروض التجارية" description="عروض الأسعار التجارية."><EmptyState title="تعذر تحميل الحساب" detail="تعذرت قراءة حسابك التجاري من Supabase." /></PageFrame>;
  if (!account || account.status !== 'approved') return <PageFrame title="العروض التجارية" description="عروض الأسعار التجارية."><EmptyState title="اعتماد الحساب مطلوب" detail="تظهر الأسعار بعد اعتماد نشاطك التجاري." /></PageFrame>;
  let listQuery = supabase.from('price_lists').select('id,name').eq('active', true);
  listQuery = account.tier_id ? listQuery.or(`tier_id.eq.${account.tier_id},business_account_id.eq.${account.id}`) : listQuery.eq('business_account_id', account.id);
  const { data: lists, error: listsError } = await listQuery;
  if (listsError) return <PageFrame title="العروض التجارية" description="قوائم الأسعار الفعلية لحسابك."><EmptyState title="تعذر تحميل قائمة الأسعار" detail="تحقق من سياسة RLS التي تسمح للتاجر المعتمد بقراءة قوائم أسعاره." /></PageFrame>;
  if (!lists?.length) return <PageFrame title="العروض التجارية" description="قوائم الأسعار الفعلية لحسابك."><EmptyState title="لا توجد قائمة أسعار مرتبطة" detail="تم الاتصال بقاعدة البيانات، لكن لا توجد قائمة أسعار فعالة مخصصة لحسابك أو فئته." /></PageFrame>;
  const validAt = new Date().toISOString();
  const { data: prices, error } = await supabase.from('product_prices').select('product_id,unit_price,min_qty,valid_until').in('price_list_id', lists.map((list) => list.id)).eq('active', true).lte('valid_from', validAt).or(`valid_until.is.null,valid_until.gt.${validAt}`).order('min_qty', { ascending: false });
  const validPrices = prices ?? [];
  const productIds = [...new Set(validPrices.map((price) => price.product_id))];
  const { data: products } = productIds.length ? await supabase.from('products').select('id,name,sku').in('id', productIds) : { data: [] };
  const productById = new Map(products?.map((product) => [product.id, product]));
  return <PageFrame title="العروض التجارية" description="الأسعار المنشورة في قوائم حسابك المعتمد.">{error ? <EmptyState title="تعذر تحميل الأسعار" detail="تحقق من سياسة RLS لجدولي price_lists وproduct_prices." /> : validPrices.length ? <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="min-w-full text-right text-sm"><thead className="bg-stone-50 text-xs text-stone-500"><tr><th className="px-4 py-3">المنتج</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3">سعر الوحدة (ج.م)</th><th className="px-4 py-3">الحد الأدنى</th><th className="px-4 py-3">صالح حتى</th></tr></thead><tbody>{validPrices.map((price, index) => <tr key={`${price.product_id}-${price.min_qty}-${index}`} className="border-t border-stone-100"><td className="px-4 py-3">{productById.get(price.product_id)?.name ?? 'منتج غير منشور'}</td><td className="px-4 py-3">{productById.get(price.product_id)?.sku ?? '—'}</td><td className="px-4 py-3">{Number(price.unit_price).toLocaleString('ar-EG')}</td><td className="px-4 py-3">{price.min_qty}</td><td className="px-4 py-3">{price.valid_until ? new Date(price.valid_until).toLocaleDateString('ar-EG') : 'بدون انتهاء'}</td></tr>)}</tbody></table></div> : <EmptyState title="لا توجد عروض نشطة" detail="لا توجد أسعار صالحة ضمن قوائم الأسعار المرتبطة بحسابك." />}</PageFrame>;
}
