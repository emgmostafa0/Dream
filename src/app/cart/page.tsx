import { PageFrame } from '@/components/site';
import { CartView } from '@/components/cart';

export default function CartPage() {
  return <PageFrame title="سلة المشتريات" description="راجع كميات منتجات الجملة قبل إرسال طلبك."><CartView checkoutHref /></PageFrame>;
}
