import type { CartItem } from '@/components/cart';
import type { WholesaleQuoteLine } from './actions';

export const checkoutNotesKey = 'dream-wholesale-order-notes-v1';
export const reviewedQuoteKey = 'dream-wholesale-reviewed-quote-v1';

export function getCheckoutQuoteSignature(
  items: Pick<CartItem, 'id' | 'quantity'>[],
  lines: Pick<WholesaleQuoteLine, 'product_id' | 'quantity' | 'minimum_quantity' | 'unit_price'>[],
  notes: string,
) {
  const normalizedItems = items
    .map((item) => ({ product_id: item.id, quantity: item.quantity }))
    .sort((a, b) => a.product_id.localeCompare(b.product_id));
  const normalizedLines = lines
    .map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      minimum_quantity: line.minimum_quantity,
      unit_price: line.unit_price == null ? null : Number(line.unit_price).toFixed(2),
    }))
    .sort((a, b) => a.product_id.localeCompare(b.product_id));
  return JSON.stringify({ items: normalizedItems, lines: normalizedLines, notes: notes.trim() });
}
