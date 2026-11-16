import type { MetadataRoute } from "next";
import { adminDb } from "./lib/firebaseAdmin";

const SITE_URL = "https://www.shazify.shop";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_URL}/contact`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/refund`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/affiliate-disclosure`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const snapshot = await adminDb.collection("products").get();
const blogSnapshot = await adminDb
  .collection("blogPosts")
  .where("status", "==", "published")
  .get();


const blogPages: MetadataRoute.Sitemap = blogSnapshot.docs
  .map((doc) => {
    const data = doc.data();

    if (!data.slug) return null;

    return {
      url: `${SITE_URL}/blog/${data.slug}`,
      lastModified:
        data.updatedAt?.toDate?.() ??
        data.publishedAt?.toDate?.() ??
        undefined,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    };
  })
  .filter((page): page is NonNullable<typeof page> => page !== null);
  const products = snapshot.docs.map((doc) => {
    const data = doc.data();

     return {
      id: doc.id,
      category: data.category,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  });

  const productPages: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${SITE_URL}/product/${product.id}`,
    lastModified:
  product.updatedAt?.toDate?.() ??
  product.createdAt?.toDate?.() ??
  undefined,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const uniqueCategories = [
    ...new Set(
      products
        .map((product) => product.category)
        .filter(Boolean)
        .map((category) =>
  String(category)
    .trim()
    .toLowerCase()
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s+/g, " ")
)
    ),
  ];

  const categoryPages: MetadataRoute.Sitemap = uniqueCategories.map(
    (category) => ({
      url: `${SITE_URL}/category/${encodeURIComponent(category)}`,
      changeFrequency: "weekly",
      priority: 0.7,
    })
  );

 return [
  ...staticPages,
  {
    url: `${SITE_URL}/blog`,
    changeFrequency: "weekly",
    priority: 0.7,
  },
  ...productPages,
  ...categoryPages,
  ...blogPages,
];
}