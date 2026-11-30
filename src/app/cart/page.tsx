import { PageFrame } from '@/components/site';
import { CartView } from '@/components/cart';
import { CheckoutSteps } from '@/components/checkout-steps';

export default function CartPage() {
  return <PageFrame title="اختيار المنتجات" description="عدّل الكميات أو احذف المنتجات قبل مراجعة الطلب."><CheckoutSteps current={1}/><CartView checkoutHref /></PageFrame>;
}
