import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

const CartContext = createContext(null);
const KEY = 'stockwise_cart';

/** The in-progress sale. Shared by the POS screen and the scanner, and kept across page reloads. */
export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  const add = useCallback(
    (product, quantity = 1) => {
      if (product.quantity <= 0) {
        toast.error(`${product.name} is out of stock.`);
        return false;
      }
      const existing = items.find((i) => i.product_id === product.id);
      const next = (existing?.quantity ?? 0) + quantity;
      if (next > product.quantity) {
        toast.error(`Only ${product.quantity} ${product.unit} of ${product.name} in stock.`);
        return false;
      }
      const line = {
        product_id: product.id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        price: product.selling_price,
        stock: product.quantity,
        quantity: next,
      };
      setItems(existing ? items.map((i) => (i.product_id === product.id ? line : i)) : [...items, line]);
      return true;
    },
    [items],
  );

  const setQuantity = useCallback((productId, quantity) => {
    setItems((current) =>
      current.map((i) => (i.product_id === productId ? { ...i, quantity: Math.max(1, Math.min(quantity, i.stock)) } : i)),
    );
  }, []);

  const remove = useCallback((productId) => setItems((c) => c.filter((i) => i.product_id !== productId)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => {
    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const units = items.reduce((sum, i) => sum + i.quantity, 0);
    return { items, add, setQuantity, remove, clear, total, units };
  }, [items, add, setQuantity, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
