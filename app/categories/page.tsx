
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Link from "next/link";
import { adminDb } from "../lib/firebaseAdmin";
import { PRODUCT_CATEGORIES } from "../lib/productCategories";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const snapshot = await adminDb.collection("products").get();

  const categoryGroups = new Map<string, {
    name: string;
    subcategories: Map<string, string>;
  }>();

  const legacyCategories = new Map<string, string>();

  // Add configured parent categories and their subcategories.
  for (const [parent, subcategories] of Object.entries(PRODUCT_CATEGORIES)) {
    const subcategoryMap = new Map<string, string>();

    for (const subcategory of subcategories) {
      subcategoryMap.set(subcategory.toLowerCase(), subcategory);
    }

    categoryGroups.set(parent.toLowerCase(), {
      name: parent,
      subcategories: subcategoryMap,
    });
  }

  // Read product categories, including older products.
  snapshot.docs.forEach((document) => {
    const data = document.data();

    const parentCategory =
      typeof data.parentCategory === "string"
        ? data.parentCategory.trim()
        : "";

    const subcategory =
      typeof data.subcategory === "string"
        ? data.subcategory.trim()
        : "";

    const legacyCategory =
      typeof data.category === "string"
        ? data.category.trim()
        : "";

    if (parentCategory) {
      const parentKey = parentCategory.toLowerCase();

      if (!categoryGroups.has(parentKey)) {
        categoryGroups.set(parentKey, {
          name: parentCategory,
          subcategories: new Map(),
        });
      }

      if (subcategory) {
        categoryGroups
          .get(parentKey)!
          .subcategories.set(subcategory.toLowerCase(), subcategory);
      }

      return;
    }

    if (legacyCategory) {
      const normalizedLegacy = legacyCategory.toLowerCase();

      // Known legacy subcategories already belong to their parent.
      const isKnownSubcategory = Object.values(PRODUCT_CATEGORIES)
        .some((items) =>
          items.some(
            (item) => item.toLowerCase() === normalizedLegacy
          )
        );

      // Known parent categories are already included.
      const isKnownParent = categoryGroups.has(normalizedLegacy);

      if (!isKnownSubcategory && !isKnownParent) {
        if (!legacyCategories.has(normalizedLegacy)) {
          legacyCategories.set(normalizedLegacy, legacyCategory);
        }
      }
    }
  });

  const categories = Array.from(categoryGroups.values()).sort(
    (a, b) => a.name.localeCompare(b.name)
  );

  const standaloneCategories = Array.from(
    legacyCategories.values()
  ).sort((a, b) => a.localeCompare(b));

  return (
    <>
      <Navbar />

      <div className="max-w-7xl mx-auto py-16 px-6">
        <h1 className="text-5xl font-bold text-center mb-12">
          Shop by Categories
        </h1>

        {categories.length > 0 || standaloneCategories.length > 0 ? (
          <div className="space-y-12">
            {categories.map((category) => (
              <section
                key={category.name}
                className="border border-gray-200 rounded-2xl p-6 sm:p-8"
              >
                <Link
                  href={`/category/${encodeURIComponent(category.name)}`}
                  className="inline-block text-3xl font-bold text-pink-600 hover:text-pink-700 transition mb-6"
                >
                  {category.name}
                </Link>

                {category.subcategories.size > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Array.from(category.subcategories.values())
                      .sort((a, b) => a.localeCompare(b))
                      .map((subcategory) => (
                        <Link
                          key={subcategory}
                          href={`/category/${encodeURIComponent(subcategory)}`}
                          className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-center font-semibold text-gray-800 hover:bg-pink-50 hover:border-pink-300 hover:text-pink-700 transition"
                        >
                          {subcategory}
                        </Link>
                      ))}
                  </div>
                )}
              </section>
            ))}

            {standaloneCategories.length > 0 && (
              <section>
                <h2 className="text-2xl font-bold mb-6">
                  Other Categories
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {standaloneCategories.map((category) => (
                    <Link
                      key={category}
                      href={`/category/${encodeURIComponent(category)}`}
                      className="bg-pink-600 text-white rounded-2xl p-8 text-center text-xl font-bold hover:bg-pink-700 transition"
                    >
                      {category}
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <p className="text-center text-gray-500">
            No categories available yet.
          </p>
        )}
      </div>

      <Footer />
    </>
  );
}
