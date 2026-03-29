'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import type { CustomerFieldValues } from './types/schema';

// =============================================================================
// CART ITEM TYPE
// =============================================================================

export interface CartItem {
  id: string;
  dpiId: string;
  dpiName: string;
  dpiSlug: string;
  quantity: number;
  unitPricePence: number;
  accentSwatchId: string;
  accentHex: string;
  personalisationData: CustomerFieldValues;
  previewImageUrl: string | null;
  reverseEnabled?: boolean;
}

// =============================================================================
// CONTEXT
// =============================================================================

interface CartContextValue {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  totalPence: number;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = 'tc3-cart';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setItems(JSON.parse(stored));
      }
    } catch {
      // Ignore parse errors
    }
    setLoaded(true);
  }, []);

  // Persist to localStorage on change
  useEffect(() => {
    if (loaded) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  }, [items, loaded]);

  const addItem = (item: CartItem) => {
    setItems((prev) => [...prev, item]);
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalPence = items.reduce(
    (sum, item) => sum + item.unitPricePence * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{ items, addItem, removeItem, clearCart, totalPence }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
