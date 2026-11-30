import { EmptyState, PageFrame } from '@/components/site';
import { productImageUrl } from '@/lib/storefront/images';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { PosTerminal } from './pos-terminal';

export const instant = false;

export default async function PosPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <PageFrame title="نقطة البيع" description="بيع مباشر مرتبط بالمخزون والفواتير."><EmptyState title="الاتصال غير مكتمل" detail="تحقق من إعدادات النظام."/></PageFrame>;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <PageFrame title="نقطة البيع" description="بيع مباشر مرتبط بالمخزون والفواتير."><EmptyState title="سجل الدخول أولًا" detail="تتطلب نقطة البيع جلسة موظف."/></PageFrame>;
  const [{ data: profile }, { data: branches }, { data: warehouses }, { data: categories }, { data: products }] = await Promise.all([
    supabase.from('profiles').select('role,branch_id,assigned_warehouse_id').eq('id', user.id).maybeSingle(),
    supabase.from('branches').select('id,name').eq('active', true).order('name'),
    supabase.from('warehouses').select('id,name,branch_id').eq('active', true).order('name'),
    supabase.from('categories').select('id,name').eq('active', true).order('sort_order').order('name'),
    supabase.from('products').select('id,name,sku,barcode,public_price,category_id,product_images(storage_path,sort_order),inventory_balances(warehouse_id,quantity)').eq('active', true).not('public_price', 'is', null).order('name').limit(300),
  ]);
  if (!profile || !['super_admin','owner','admin','sales'].includes(profile.role)) return <PageFrame title="نقطة البيع" description="بيع مباشر مرتبط بالمخزون والفواتير."><EmptyState title="لا تملك صلاحية الوصول" detail="هذه الشاشة متاحة لموظفي المبيعات المخولين."/></PageFrame>;
  const permittedBranches = profile.role === 'super_admin' || ['owner','admin'].includes(profile.role) ? branches ?? [] : (branches ?? []).filter((branch) => branch.id === profile.branch_id);
  const permittedWarehouses = profile.role === 'super_admin' || ['owner','admin'].includes(profile.role) ? warehouses ?? [] : (warehouses ?? []).filter((warehouse) => warehouse.id === profile.assigned_warehouse_id || warehouse.branch_id === profile.branch_id);
  const terminalWarehouses = permittedWarehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name, branchId: warehouse.branch_id }));
  const initialBranchId = profile.branch_id ?? permittedBranches[0]?.id ?? '';
  const initialWarehouseId = profile.assigned_warehouse_id ?? permittedWarehouses.find((warehouse) => warehouse.branch_id === initialBranchId)?.id ?? permittedWarehouses[0]?.id ?? '';
  if (!initialBranchId || !initialWarehouseId) return <PageFrame title="نقطة البيع" description="بيع مباشر مرتبط بالمخزون والفواتير."><EmptyState title="يلزم تعيين فرع ومخزن" detail="اربط الموظف بفرع ومخزن نشطين قبل فتح نقطة البيع."/></PageFrame>;
  const catalog = (products ?? []).map((product) => {
    const image = [...product.product_images].sort((a, b) => a.sort_order - b.sort_order)[0];
    const stockByWarehouse = Object.fromEntries(product.inventory_balances.map((item) => [item.warehouse_id, item.quantity]));
    return { id: product.id, name: product.name, sku: product.sku, barcode: product.barcode, publicPrice: Number(product.public_price), categoryId: product.category_id, stockByWarehouse, imageUrl: image ? productImageUrl(image.storage_path) : null };
  });
  return <PageFrame title="نقطة البيع" description="إتمام عمليات البيع وحفظ الفاتورة والدفع وحركة المخزون."><PosTerminal products={catalog} categories={categories ?? []} branches={permittedBranches} warehouses={terminalWarehouses} initialBranchId={initialBranchId} initialWarehouseId={initialWarehouseId} canDiscount={['super_admin','owner','admin'].includes(profile.role)}/></PageFrame>;
}
