
"use client";

import Image from "next/image";
import { useCart } from "../hooks/useCart";
import Link from "next/link";
import { formatPrice } from "../lib/currency";
import { useCurrency } from "../context/CurrencyContext";

export default function CartPage() {
  const {
    cart,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    totalItems,
    totalPrice,
    clearCart,
  } = useCart();

  const { currency } = useCurrency();

  return (
    <>
      {cart.length === 0 ? (
        <div className="text-center py-20">
          <h2 className="text-2xl font-bold">
            Your cart is empty 🛒
          </h2>

          <p className="text-gray-500 mt-2">
            Add some products to start shopping.
          </p>

          <Link
            href="/"
            className="inline-block mt-6 bg-pink-600 text-white px-6 py-2 rounded hover:bg-pink-700"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="max-w-7xl mx-auto p-4 md:p-10">
          <h1 className="text-3xl md:text-4xl font-bold">
            Shopping Cart
          </h1>

          <p className="mt-4">
            Total Products: {totalItems}
          </p>

          {cart.map((item) => {
            const itemKey = `${item.id}-${item.selectedSize ?? "default"}`;

            const maxStock =
              item.selectedSize !== undefined
                ? item.sizeStock
                : item.stock;

            const canIncrease =
              maxStock === undefined ||
              item.quantity < maxStock;

            return (
              <div
                key={itemKey}
                className="w-full flex flex-col md:flex-row md:items-center md:justify-between gap-5 border rounded-xl p-5 mt-5 shadow-md hover:shadow-lg transition"
              >
                <div className="flex items-center gap-4">
                  <Image
                    src={item.image}
                    alt={item.name}
                    width={120}
                    height={120}
                    className="rounded-xl object-cover"
                  />

                  <div>
                    <h2 className="font-bold text-lg">
                      {item.name}
                    </h2>

                    <p className="text-gray-600">
                      {item.category}
                    </p>

                    {item.selectedSize !== undefined && (
                      <div className="mt-2">
                        <p className="font-semibold">
                          Size: {item.selectedSize}
                        </p>

                        <p className="text-sm text-gray-500">
                          Available: {item.sizeStock}
                        </p>
                      </div>
                    )}

                    <p className="mt-2">
                      Price: {formatPrice(item.price, currency)}
                    </p>

                    <div className="flex items-center gap-3 mt-3">
                      <button
                        onClick={() =>
                          decreaseQuantity(
                            item.id,
                            item.selectedSize
                          )
                        }
                        className="bg-gray-200 px-3 py-1 rounded"
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        -
                      </button>

                      <span className="font-semibold">
                        {item.quantity}
                      </span>

                      <button
                        onClick={() =>
                          increaseQuantity(
                            item.id,
                            item.selectedSize
                          )
                        }
                        disabled={!canIncrease}
                        className="bg-pink-600 text-white px-3 py-1 rounded disabled:bg-gray-300 disabled:cursor-not-allowed"
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        +
                      </button>
                    </div>

                    {!canIncrease && (
                      <p className="text-sm text-red-600 mt-1">
                        Maximum available stock reached.
                      </p>
                    )}

                    <button
                      onClick={() =>
                        removeFromCart(
                          item.id,
                          item.selectedSize
                        )
                      }
                      className="mt-3 text-red-600 font-semibold"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="font-bold text-lg md:text-right">
                  {formatPrice(
                    item.price * item.quantity,
                    currency
                  )}
                </div>
              </div>
            );
          })}

          <div className="mt-10 border-t pt-6">
            <h2 className="text-2xl font-bold">
              Cart Summary
            </h2>

            <p className="mt-3">
              Total Items: <strong>{totalItems}</strong>
            </p>

            <p className="mt-2">
              Total Price:{" "}
              <strong>
                {formatPrice(totalPrice, currency)}
              </strong>
            </p>

            <div className="flex flex-wrap gap-4 mt-6">
              <button
                onClick={clearCart}
                className="bg-red-500 text-white px-6 py-2 rounded hover:bg-red-600"
              >
                Clear Cart
              </button>

              <Link
                href="/checkout"
                className="bg-pink-600 text-white px-6 py-2 rounded hover:bg-pink-700"
              >
                Checkout
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
