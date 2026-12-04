
"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
} from "react";

import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { db } from "../lib/firebase";
import { useAuth } from "./AuthContext";

export interface WishlistSize {
  name: string;
  stock: number;
}

export interface WishlistItem {
  id: string;
  name: string;
  category: string;
  image: string;
  price: number;
  oldPrice: number;
  rating: number;

  // Optional product details
  affiliateLink?: string;
  sizes?: WishlistSize[];
  stock?: number;
}

interface WishlistContextType {
  wishlist: WishlistItem[];
  addToWishlist: (product: WishlistItem) => void;
  removeFromWishlist: (id: string) => void;
  isInWishlist: (id: string) => boolean;
}

const WishlistContext = createContext<
  WishlistContextType | undefined
>(undefined);

export function WishlistProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);

  const { user, loading } = useAuth();

  useEffect(() => {
    const loadWishlist = async () => {
      if (loading) return;

      if (!user) {
        setWishlist([]);
        return;
      }

      try {
        const q = query(
          collection(db, "wishlists"),
          where("userId", "==", user.uid)
        );

        const snapshot = await getDocs(q);

        const data = snapshot.docs.map((document) => ({
          ...(document.data() as WishlistItem),
        }));

        setWishlist(data);
      } catch (error) {
        console.error("Failed to load wishlist:", error);
      }
    };

    loadWishlist();
  }, [user, loading]);

  const addToWishlist = async (product: WishlistItem) => {
    if (!user) {
      alert("Please login to use Wishlist.");
      return;
    }

    if (wishlist.some((item) => item.id === product.id)) {
      return;
    }

    try {
      const wishlistProduct: WishlistItem = {
        id: product.id,
        name: product.name,
        category: product.category,
        image: product.image,
        price: product.price,
        oldPrice: product.oldPrice,
        rating: product.rating,

        ...(product.affiliateLink
          ? { affiliateLink: product.affiliateLink }
          : {}),

        ...(Array.isArray(product.sizes)
          ? {
              sizes: product.sizes.map((size) => ({
                name: size.name,
                stock: size.stock,
              })),
            }
          : {}),

        ...(product.stock !== undefined
          ? { stock: product.stock }
          : {}),
      };

      await addDoc(collection(db, "wishlists"), {
        ...wishlistProduct,
        userId: user.uid,
      });

      setWishlist((prev) => [
        ...prev,
        wishlistProduct,
      ]);
    } catch (error) {
      console.error("Failed to add to wishlist:", error);
      alert("Failed to add to wishlist.");
    }
  };

  const removeFromWishlist = async (id: string) => {
    if (!user) return;

    try {
      const q = query(
        collection(db, "wishlists"),
        where("userId", "==", user.uid),
        where("id", "==", id)
      );

      const snapshot = await getDocs(q);

      for (const document of snapshot.docs) {
        await deleteDoc(doc(db, "wishlists", document.id));
      }

      setWishlist((prev) =>
        prev.filter((item) => item.id !== id)
      );
    } catch (error) {
      console.error("Failed to remove from wishlist:", error);
    }
  };

  const isInWishlist = (id: string) => {
    return wishlist.some((item) => item.id === id);
  };

  return (
    <WishlistContext.Provider
      value={{
        wishlist,
        addToWishlist,
        removeFromWishlist,
        isInWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);

  if (!context) {
    throw new Error(
      "useWishlist must be used inside WishlistProvider"
    );
  }

  return context;
}
