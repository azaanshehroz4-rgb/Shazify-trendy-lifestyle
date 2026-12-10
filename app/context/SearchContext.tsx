
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

export type SearchProduct = {
  id: string;
  name: string;
  category: string;
  parentCategory: string;
  subcategory: string;
};

type SearchContextType = {
  search: string;
  setSearch: (value: string) => void;
  searchProducts: SearchProduct[];
  searchLoading: boolean;
  searchError: boolean;
};

const SearchContext = createContext<SearchContextType | undefined>(
  undefined
);

export function SearchProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [searchProducts, setSearchProducts] = useState<SearchProduct[]>([]);
  const [searchLoading, setSearchLoading] = useState(true);
  const [searchError, setSearchError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSearchProducts() {
      try {
        const response = await fetch("/api/search");

        if (!response.ok) {
          throw new Error("Failed to load search products.");
        }

        const data = await response.json();

        if (!Array.isArray(data.products)) {
          throw new Error("Invalid search products response.");
        }

        if (!cancelled) {
          setSearchProducts(data.products);
          setSearchError(false);
        }
      } catch (error) {
        console.error("Search products loading error:", error);

        if (!cancelled) {
          setSearchError(true);
        }
      } finally {
        if (!cancelled) {
          setSearchLoading(false);
        }
      }
    }

    loadSearchProducts();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SearchContext.Provider
      value={{
        search,
        setSearch,
        searchProducts,
        searchLoading,
        searchError,
      }}
    >
      {children}
    </SearchContext.Provider>
  );
}

export function useSearch() {
  const context = useContext(SearchContext);

  if (!context) {
    throw new Error("useSearch must be used inside SearchProvider");
  }

  return context;
}
