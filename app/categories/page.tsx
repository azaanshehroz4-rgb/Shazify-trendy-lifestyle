
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Link from "next/link";
import { adminDb } from "../lib/firebaseAdmin";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const snapshot = await adminDb.collection("products").get();

  const categoriesMap = new Map<string, string>();

  snapshot.docs.forEach((document) => {
    const data = document.data();

    if (typeof data.category !== "string") {
      return;
    }

    const category = data.category.trim();

    if (!category) {
      return;
    }

    const normalizedCategory = category.toLowerCase();

    if (!categoriesMap.has(normalizedCategory)) {
      categoriesMap.set(normalizedCategory, category);
    }
  });

  const categories = Array.from(categoriesMap.values()).sort(
    (a, b) => a.localeCompare(b)
  );

  return (
    <>
      <Navbar />

      <div className="max-w-7xl mx-auto py-16 px-6">
        <h1 className="text-5xl font-bold text-center mb-12">
          Shop by Categories
        </h1>

        {categories.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {categories.map((category) => (
              <Link
                key={category}
                href={`/category/${encodeURIComponent(category)}`}
                className="bg-pink-600 text-white rounded-2xl p-10 text-center text-2xl font-bold hover:bg-pink-700 transition"
              >
                {category}
              </Link>
            ))}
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
