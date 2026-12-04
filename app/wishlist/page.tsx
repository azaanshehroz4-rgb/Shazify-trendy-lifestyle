
"use client";

import Image from "next/image";
import Link from "next/link";
import { useWishlist } from "../context/WishlistContext";
import { useCart } from "../hooks/useCart";
import { formatPrice } from "../lib/currency";
import { useCurrency } from "../context/CurrencyContext";

export default function WishlistPage() {
  const {
    wishlist,
    removeFromWishlist,
  } = useWishlist();

  const { addToCart } = useCart();
  const { currency } = useCurrency();

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-10">
      <h1 className="text-3xl md:text-4xl font-bold mb-8">
        ❤️ My Wishlist
      </h1>

      {wishlist.length === 0 ? (
        <div className="text-center py-20">
          <h2 className="text-2xl font-bold">
            Your Wishlist is Empty ❤️
          </h2>

          <p className="text-gray-500 mt-3">
            Save products you like.
          </p>

          <Link
            href="/"
            className="inline-block mt-6 bg-pink-600 text-white px-6 py-2 rounded"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {wishlist.map((item) => {
            const hasConfiguredSizes =
              !item.affiliateLink &&
              Array.isArray(item.sizes) &&
              item.sizes.length > 0;

            return (
              <div
                key={item.id}
                className="flex flex-col md:flex-row md:justify-between md:items-center gap-5 border rounded-xl p-5 shadow"
              >
                <div className="flex gap-5 items-center">
                  <Image
                    src={item.image}
                    alt={item.name}
                    width={120}
                    height={120}
                    className="rounded-lg object-cover"
                  />

                  <div>
                    <h2 className="text-xl font-bold">
                      {item.name}
                    </h2>

                    <p>{item.category}</p>

                    <p className="text-pink-600 font-bold mt-2">
                      {formatPrice(item.price, currency)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  {item.affiliateLink ? (
                    <a
                      href={item.affiliateLink}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="bg-orange-500 text-white px-5 py-2 rounded text-center"
                    >
                      Buy on AliExpress
                    </a>
                  ) : hasConfiguredSizes ? (
                    <Link
                      href={`/product/${item.id}`}
                      className="bg-pink-600 text-white px-5 py-2 rounded text-center"
                    >
                      Choose Size
                    </Link>
                  ) : (
                    <button
                      onClick={() => {
                        addToCart(item);
                        removeFromWishlist(item.id);
                      }}
                      className="bg-pink-600 text-white px-5 py-2 rounded"
                    >
                      Move to Cart
                    </button>
                  )}

                  <button
                    onClick={() => removeFromWishlist(item.id)}
                    className="bg-red-500 text-white px-5 py-2 rounded"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
