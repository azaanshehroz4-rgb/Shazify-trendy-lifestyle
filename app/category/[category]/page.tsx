
import { db } from "../../lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import type { Metadata } from "next";
import CategoryProducts from "../categoryproducts";

const SITE_URL = "https://www.shazify.shop";

// Convert Firestore values into plain serializable JavaScript values
function serializeFirestoreValue(value: any): any {
  if (value == null) {
    return value;
  }

  // Convert Firestore Timestamp into ISO string
  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }

  // Convert JavaScript Date into ISO string
  if (value instanceof Date) {
    return value.toISOString();
  }

  // Recursively convert arrays
  if (Array.isArray(value)) {
    return value.map(serializeFirestoreValue);
  }

  // Recursively convert nested objects
  if (typeof value === "object") {
    const serialized: Record<string, any> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      serialized[key] = serializeFirestoreValue(nestedValue);
    }

    return serialized;
  }

  return value;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;

  const categoryName =
    category.charAt(0).toUpperCase() + category.slice(1);

  const title = `${categoryName} Products`;

  const description = `Explore ${categoryName.toLowerCase()} products on Shazify. Discover trendy products, stylish finds and popular items for your shopping needs.`;

  return {
    title,
    description,

    keywords: [
      categoryName,
      `${categoryName} products`,
      `shop ${categoryName}`,
      "Shazify",
      "online shopping",
      "trendy products",
    ],

    alternates: {
      canonical: `${SITE_URL}/category/${category}`,
    },

    openGraph: {
      title,
      description,
      url: `${SITE_URL}/category/${category}`,
      siteName: "Shazify",
      type: "website",
      images: [
        {
          url: "https://www.shazify.shop/images/shazify-og.jpg",
          width: 1200,
          height: 630,
          alt: `${categoryName} Products | Shazify`,
        },
      ],
    },

    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["https://www.shazify.shop/images/shazify-og.jpg"],
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;

  const snapshot = await getDocs(collection(db, "products"));

  const products = snapshot.docs.map((document) => {
    const data = document.data();

    return serializeFirestoreValue({
      ...data,
      id: document.id,
    });
  });

  const decodedCategory = decodeURIComponent(category);

  const filteredProducts = products.filter(
    (product: any) =>
      product.category?.trim().toLowerCase() ===
      decodedCategory.trim().toLowerCase()
  );

  return (
    <div className="max-w-7xl mx-auto p-10">
      <h1 className="text-4xl font-bold capitalize mb-8">
        {category}
      </h1>

      <CategoryProducts products={filteredProducts} />
    </div>
  );
}
