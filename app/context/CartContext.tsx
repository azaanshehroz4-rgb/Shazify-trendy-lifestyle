
"use client";

import {
  createContext,
  useContext,
  useState,
  ReactNode,
} from "react";

export interface CartItem {
  id: string;
  name: string;
  category: string;
  image: string;
  price: number;
  oldPrice: number;
  rating: number;
  quantity: number;

  // Size-specific product details
  selectedSize?: string;
  sizeStock?: number;

  // Overall stock for products without sizes
  stock?: number;
}

interface CartContextType {
  cart: CartItem[];

  addToCart: (product: Omit<CartItem, "quantity">) => void;

  removeFromCart: (id: string, selectedSize?: string) => void;

  increaseQuantity: (id: string, selectedSize?: string) => void;

  decreaseQuantity: (id: string, selectedSize?: string) => void;

  clearCart: () => void;

  totalItems: number;

  totalPrice: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

// Identify cart items using both product ID and selected size.
function isSameCartItem(
  item: CartItem,
  id: string,
  selectedSize?: string
) {
  return (
    item.id === id &&
    (item.selectedSize ?? "") === (selectedSize ?? "")
  );
}

// Get the maximum available quantity for this cart item.
function getMaxStock(item: CartItem): number | undefined {
  const availableStock =
    item.selectedSize !== undefined
      ? item.sizeStock
      : item.stock;

  if (availableStock === undefined) {
    return undefined;
  }

  if (
    !Number.isSafeInteger(availableStock) ||
    availableStock < 0
  ) {
    return 0;
  }

  return availableStock;
}

export function CartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [cart, setCart] = useState<CartItem[]>([]);

  const addToCart = (product: Omit<CartItem, "quantity">) => {
    setCart((prev) => {
      // A selected size must have valid available stock.
      if (
        product.selectedSize !== undefined &&
        (
          !Number.isSafeInteger(product.sizeStock) ||
          product.sizeStock! <= 0
        )
      ) {
        return prev;
      }

      const existing = prev.find((item) =>
        isSameCartItem(
          item,
          product.id,
          product.selectedSize
        )
      );

      const maxStock = getMaxStock({
        ...product,
        quantity: 1,
      });

      // Do not add products that are out of stock.
      if (maxStock === 0) {
        return prev;
      }

      if (existing) {
        // Do not exceed the available stock.
        if (
          maxStock !== undefined &&
          existing.quantity >= maxStock
        ) {
          return prev;
        }

        return prev.map((item) =>
          isSameCartItem(
            item,
            product.id,
            product.selectedSize
          )
            ? {
                ...item,
                quantity:
                  maxStock !== undefined
                    ? Math.min(item.quantity + 1, maxStock)
                    : item.quantity + 1,
              }
            : item
        );
      }

      return [
        ...prev,
        {
          ...product,
          quantity: 1,
        },
      ];
    });
  };

  const removeFromCart = (
    id: string,
    selectedSize?: string
  ) => {
    setCart((prev) =>
      prev.filter(
        (item) => !isSameCartItem(item, id, selectedSize)
      )
    );
  };

  const increaseQuantity = (
    id: string,
    selectedSize?: string
  ) => {
    setCart((prev) =>
      prev.map((item) => {
        if (!isSameCartItem(item, id, selectedSize)) {
          return item;
        }

        const maxStock = getMaxStock(item);

        if (
          maxStock !== undefined &&
          item.quantity >= maxStock
        ) {
          return item;
        }

        return {
          ...item,
          quantity: item.quantity + 1,
        };
      })
    );
  };

  const decreaseQuantity = (
    id: string,
    selectedSize?: string
  ) => {
    setCart((prev) =>
      prev
        .map((item) =>
          isSameCartItem(item, id, selectedSize)
            ? {
                ...item,
                quantity: item.quantity - 1,
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const totalPrice = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        increaseQuantity,
        decreaseQuantity,
        clearCart,
        totalItems,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCartContext() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCartContext must be used inside CartProvider"
    );
  }

  return context;
}
