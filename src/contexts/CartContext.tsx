import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { roundMoney } from '../lib/utils/currency';
import type { CartItem, MenuAddon, MenuItem, MenuVariant } from '../types';

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  initScope: (restaurantId: string, tableId: string) => void;
  addToCart: (params: {
    menuItem: MenuItem;
    quantity: number;
    selectedVariant?: MenuVariant;
    selectedAddons: MenuAddon[];
    specialInstructions: string;
  }) => void;
  updateQuantity: (cartKey: string, delta: number) => void;
  removeItem: (cartKey: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function buildCartKey(
  itemId: string,
  variantId?: string,
  addonIds: string[] = [],
  instructions = '',
): string {
  const sortedAddons = [...addonIds].sort().join(',');
  return `${itemId}__${variantId || 'base'}__${sortedAddons}__${instructions.trim()}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [scopeKey, setScopeKey] = useState<string>('');
  const [items, setItems] = useState<CartItem[]>([]);

  const initScope = useCallback((restaurantId: string, tableId: string) => {
    const key = `restoflow_cart_${restaurantId}_${tableId}`;
    setScopeKey(key);
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        setItems(JSON.parse(saved) as CartItem[]);
      } else {
        setItems([]);
      }
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    if (!scopeKey) return;
    try {
      localStorage.setItem(scopeKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, scopeKey]);

  const addToCart = useCallback(
    (params: {
      menuItem: MenuItem;
      quantity: number;
      selectedVariant?: MenuVariant;
      selectedAddons: MenuAddon[];
      specialInstructions: string;
    }) => {
      const addonSum = params.selectedAddons.reduce((s, a) => s + a.price, 0);
      const variantDelta = params.selectedVariant?.priceDelta ?? 0;
      const unitTotal = roundMoney(params.menuItem.price + variantDelta + addonSum);
      const cartKey = buildCartKey(
        params.menuItem.id,
        params.selectedVariant?.id,
        params.selectedAddons.map((a) => a.id),
        params.specialInstructions,
      );

      const explicitFoodType =
        params.menuItem.foodType === 'veg' || params.menuItem.foodType === 'nonVeg'
          ? params.menuItem.foodType
          : undefined;

      setItems((prev) => {
        const existingIdx = prev.findIndex((i) => i.cartKey === cartKey);
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...updated[existingIdx],
            ...(explicitFoodType ? { foodType: explicitFoodType } : {}),
            quantity: updated[existingIdx].quantity + params.quantity,
          };
          return updated;
        }
        return [
          ...prev,
          {
            cartKey,
            menuItem: params.menuItem,
            ...(explicitFoodType ? { foodType: explicitFoodType } : {}),
            quantity: params.quantity,
            selectedVariant: params.selectedVariant,
            selectedAddons: params.selectedAddons,
            specialInstructions: params.specialInstructions,
            unitTotal,
          },
        ];
      });
    },
    [],
  );

  const updateQuantity = useCallback((cartKey: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((cartKey: string) => {
    setItems((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const itemCount = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);
  const subtotal = useMemo(
    () => roundMoney(items.reduce((s, i) => s + i.unitTotal * i.quantity, 0)),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        initScope,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
