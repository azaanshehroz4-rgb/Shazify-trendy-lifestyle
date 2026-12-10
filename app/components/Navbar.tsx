
"use client";

import Image from "next/image";
import { Heart, Menu, X, Search } from "lucide-react";
import { useState, useEffect, useMemo, useRef } from "react";
import { useWishlist } from "../context/WishlistContext";
import { useSearch } from "../context/SearchContext";
import Link from "next/link";
import { useCart } from "../hooks/useCart";
import { useAuth } from "../context/AuthContext";
import { useRouter } from "next/navigation";
import { useCurrency } from "../context/CurrencyContext";
import type { Currency } from "../lib/currency";

type SearchSuggestion = {
  id: string;
  label: string;
  type: "product" | "parent" | "subcategory" | "category";
  href: string;
};

export default function Navbar() {
  const { totalItems } = useCart();
  const { wishlist } = useWishlist();

  const {
    search,
    setSearch,
    searchProducts,
    searchLoading,
    searchError,
  } = useSearch();

  const { user, logout } = useAuth();
  const router = useRouter();

  const { currency, setCurrency } = useCurrency();

  const [menuOpen, setMenuOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const searchAreaRef = useRef<HTMLDivElement>(null);

  const closeMenu = () => {
    setMenuOpen(false);
  };

  const handleCurrencyChange = (newCurrency: Currency) => {
    setCurrency(newCurrency);
  };

  const handleLogout = async () => {
    await logout();
    router.push("/");
    closeMenu();
  };

  // Close suggestions when clicking outside the search area.
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchAreaRef.current &&
        !searchAreaRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Build unique category and product suggestions from shared search data.
  const suggestions = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return [];
    }

    const categoryMap = new Map<string, SearchSuggestion>();

    searchProducts.forEach((product) => {
      if (product.parentCategory?.trim()) {
        const parent = product.parentCategory.trim();

        categoryMap.set(`parent:${parent.toLowerCase()}`, {
          id: `parent:${parent.toLowerCase()}`,
          label: parent,
          type: "parent",
          href: `/category/${encodeURIComponent(parent)}`,
        });
      }

      if (product.subcategory?.trim()) {
        const subcategory = product.subcategory.trim();

        categoryMap.set(`subcategory:${subcategory.toLowerCase()}`, {
          id: `subcategory:${subcategory.toLowerCase()}`,
          label: subcategory,
          type: "subcategory",
          href: `/category/${encodeURIComponent(subcategory)}`,
        });
      }

      // Preserve categories from older products.
      if (
        !product.parentCategory?.trim() &&
        !product.subcategory?.trim() &&
        product.category?.trim()
      ) {
        const category = product.category.trim();

        categoryMap.set(`category:${category.toLowerCase()}`, {
          id: `category:${category.toLowerCase()}`,
          label: category,
          type: "category",
          href: `/category/${encodeURIComponent(category)}`,
        });
      }
    });

    const matchingCategories = Array.from(categoryMap.values())
      .filter((item) => item.label.toLowerCase().includes(query))
      .sort((a, b) => {
        const order = {
          parent: 0,
          subcategory: 1,
          category: 2,
          product: 3,
        };

        return order[a.type] - order[b.type];
      });

    const matchingProducts: SearchSuggestion[] = searchProducts
      .filter((product) =>
        product.name.toLowerCase().includes(query)
      )
      .slice(0, 6)
      .map((product) => ({
        id: `product:${product.id}`,
        label: product.name,
        type: "product",
        href: `/product/${product.id}`,
      }));

    return [...matchingCategories, ...matchingProducts].slice(0, 8);
  }, [search, searchProducts]);

  const handleSuggestionClick = (suggestion: SearchSuggestion) => {
    setShowSuggestions(false);
    setSearch("");
    router.push(suggestion.href);
  };

  const renderSearchBox = (mobile = false) => (
    <div className={mobile ? "md:hidden mt-4" : "hidden md:block flex-1 max-w-md mx-4"}>
      <div className="relative">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="text"
            placeholder="Search Products & Categories..."
            value={search}
            onFocus={() => setShowSuggestions(true)}
            onChange={(event) => {
              setSearch(event.target.value);
              setShowSuggestions(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && suggestions.length > 0) {
                event.preventDefault();
                handleSuggestionClick(suggestions[0]);
              }
            }}
            aria-label="Search products and categories"
            aria-expanded={showSuggestions && search.trim().length > 0}
            className="w-full border border-gray-300 rounded-lg pl-10 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-pink-500"
          />
        </div>

        {showSuggestions && search.trim().length > 0 && (
          <div className="absolute z-50 top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden max-h-96 overflow-y-auto">

            {searchLoading ? (
              <p className="px-4 py-4 text-sm text-gray-500">
                Loading suggestions...
              </p>
            ) : searchError ? (
              <p className="px-4 py-4 text-sm text-red-500">
                Search suggestions could not be loaded.
              </p>
            ) : suggestions.length > 0 ? (
              <div className="py-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    onClick={() => handleSuggestionClick(suggestion)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-pink-50 transition"
                  >
                    <span className="text-sm text-gray-800 font-medium">
                      {suggestion.label}
                    </span>

                    <span className="text-[10px] uppercase tracking-wide text-pink-600 font-semibold shrink-0">
                      {suggestion.type === "parent"
                        ? "Category"
                        : suggestion.type === "subcategory"
                          ? "Subcategory"
                          : suggestion.type === "category"
                            ? "Category"
                            : "Product"}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="px-4 py-4 text-sm text-gray-500">
                No matching products or categories found.
              </p>
            )}

          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* TOP HEADER */}
      <header className="bg-white shadow-md">
        <div
          ref={searchAreaRef}
          className="max-w-7xl mx-auto px-4 sm:px-6 py-3"
        >

          {/* Desktop + Mobile Top Row */}
          <div className="flex items-center justify-between gap-3">

            {/* SHAZIFY LOGO */}
            <Link
              href="/"
              onClick={() => {
                closeMenu();
                setShowSuggestions(false);
              }}
              className="flex items-center gap-2 shrink-0"
              aria-label="Shazify Home"
            >
              <Image
                src="/shazify-monogram.png"
                alt="Shazify Shopping Bag Logo"
                width={55}
                height={55}
                priority
                className="object-contain w-11 h-11 sm:w-14 sm:h-14"
              />

              <span className="text-xl sm:text-2xl font-extrabold tracking-wide text-[#8B004B]">
                SHAZIFY
              </span>
            </Link>

            {/* Search - Desktop */}
            {renderSearchBox()}

            {/* Currency Selector */}
            <div className="hidden md:block shrink-0">
              <select
                value={currency}
                onChange={(e) =>
                  handleCurrencyChange(e.target.value as Currency)
                }
                className="border border-pink-600 text-pink-600 rounded-lg px-3 py-2.5 font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-pink-500"
              >
                <option value="PKR">🇵🇰 PKR</option>
                <option value="USD">🇺🇸 USD</option>
                <option value="EUR">🇪🇺 EUR</option>
                <option value="GBP">🇬🇧 GBP</option>
              </select>
            </div>

            {/* Desktop Cart + Wishlist */}
            <div className="hidden md:flex items-center gap-3 shrink-0">
              <Link
                href="/cart"
                className="bg-pink-600 text-white px-6 py-3 rounded-lg hover:bg-pink-700 transition whitespace-nowrap"
              >
                Cart ({totalItems})
              </Link>

              <Link
                href="/wishlist"
                className="bg-white border border-pink-600 text-pink-600 px-5 py-3 rounded-lg hover:bg-pink-600 hover:text-white transition flex items-center gap-2 whitespace-nowrap"
              >
                <Heart size={20} />
                ({wishlist.length})
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="md:hidden text-pink-600 p-2"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={28} /> : <Menu size={28} />}
            </button>
          </div>

          {/* Mobile Search */}
          {renderSearchBox(true)}

        </div>
      </header>

      {/* NAVIGATION */}
      <nav className="bg-pink-600 text-white">

        {/* Desktop Navigation */}
        <div className="hidden md:flex max-w-7xl mx-auto items-center gap-8 px-6 py-4 font-semibold">

          <Link href="/" className="hover:text-yellow-300 transition">
            Home
          </Link>

          <Link href="/categories" className="hover:text-yellow-300 transition">
            Categories
          </Link>

          <Link href="/deals" className="hover:text-yellow-300 transition">
            Deals
          </Link>

          <Link href="/blog" className="hover:text-yellow-300 transition">
            Blog
          </Link>

          <Link href="/about" className="hover:text-yellow-300 transition">
            About
          </Link>

          <Link href="/contact" className="hover:text-yellow-300 transition">
            Contact
          </Link>

          {user ? (
            <>
              <Link href="/account" className="hover:text-yellow-300 transition">
                My Account
              </Link>

              {user.email === "shazifyofficial@gmail.com" && (
                <Link href="/admin" className="hover:text-yellow-300 transition">
                  Admin Dashboard
                </Link>
              )}

              <button onClick={handleLogout} className="hover:text-yellow-300 transition">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="hover:text-yellow-300 transition">
                Login
              </Link>

              <Link href="/signup" className="hover:text-yellow-300 transition">
                Sign Up
              </Link>
            </>
          )}

        </div>

        {/* Mobile Navigation */}
        {menuOpen && (
          <div className="md:hidden px-5 pb-5 pt-3 space-y-3 font-semibold">

            <Link href="/" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              Home
            </Link>

            <Link href="/categories" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              Categories
            </Link>

            <Link href="/deals" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              Deals
            </Link>

            <Link href="/blog" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              Blog
            </Link>

            <Link href="/about" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              About
            </Link>

            <Link href="/contact" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
              Contact
            </Link>

            {/* Mobile Currency Selector */}
            <div className="pt-3">
              <select
                value={currency}
                onChange={(e) =>
                  handleCurrencyChange(e.target.value as Currency)
                }
                className="w-full border border-white rounded-lg px-3 py-2.5 bg-white text-pink-600 font-semibold focus:outline-none"
              >
                <option value="PKR">🇵🇰 PKR</option>
                <option value="USD">🇺🇸 USD</option>
                <option value="EUR">🇪🇺 EUR</option>
                <option value="GBP">🇬🇧 GBP</option>
              </select>
            </div>

            {user ? (
              <>
                <Link href="/account" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
                  My Account
                </Link>

                {user.email === "shazifyofficial@gmail.com" && (
                  <Link href="/admin" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
                    Admin Dashboard
                  </Link>
                )}

                <button onClick={handleLogout} className="block py-2 hover:text-yellow-300">
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
                  Login
                </Link>

                <Link href="/signup" onClick={closeMenu} className="block py-2 hover:text-yellow-300">
                  Sign Up
                </Link>
              </>
            )}

            {/* Mobile Cart + Wishlist */}
            <div className="flex gap-3 pt-3 border-t border-pink-400">

              <Link
                href="/cart"
                onClick={closeMenu}
                className="flex-1 text-center bg-white text-pink-600 px-4 py-3 rounded-lg"
              >
                🛒 Cart ({totalItems})
              </Link>

              <Link
                href="/wishlist"
                onClick={closeMenu}
                className="flex-1 text-center bg-white text-pink-600 px-4 py-3 rounded-lg flex items-center justify-center gap-2"
              >
                <Heart size={18} />
                ({wishlist.length})
              </Link>

            </div>

          </div>
        )}

      </nav>
    </>
  );
}
