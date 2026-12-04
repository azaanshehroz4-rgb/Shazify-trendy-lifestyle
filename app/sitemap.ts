
import type { MetadataRoute } from "next";
import { adminDb } from "./lib/firebaseAdmin";

const SITE_URL = "https://www.shazify.shop";

export const revalidate = 3600;

// Safely convert Firestore Timestamp, Date, or date string
function getLastModified(value: unknown): Date | undefined {
  if (!value) return undefined;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }

  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime())
      ? date
      : undefined;
  }

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  return undefined;
}

function normalizeCategory(category: unknown): string | null {
  if (typeof category !== "string") return null;

  const normalized = category
    .trim()
    .toLowerCase()
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s+/g, " ");

  return normalized || null;
}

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
  url: `${SITE_URL}/about`,
  changeFrequency: "monthly",
  priority: 0.7,
},
{
  url: `${SITE_URL}/shipping`,
  changeFrequency: "monthly",
  priority: 0.7,
},
{
  url: `${SITE_URL}/deals`,
  changeFrequency: "daily",
  priority: 0.8,
},
{
  url: `${SITE_URL}/categories`,
  changeFrequency: "weekly",
  priority: 0.8,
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
    {
      url: `${SITE_URL}/blog`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
  ];

  const [productSnapshot, blogSnapshot] = await Promise.all([
    adminDb.collection("products").get(),
    adminDb
      .collection("blogPosts")
      .where("status", "==", "published")
      .get(),
  ]);

  // Product pages
  const productPages: MetadataRoute.Sitemap =
    productSnapshot.docs.map((doc) => {
      const data = doc.data();

      return {
        url: `${SITE_URL}/product/${doc.id}`,
        lastModified:
          getLastModified(data.updatedAt) ??
          getLastModified(data.createdAt),
        changeFrequency: "weekly",
        priority: 0.8,
      };
    });

  // Published blog pages
  const blogPages: MetadataRoute.Sitemap = blogSnapshot.docs
    .map((doc) => {
      const data = doc.data();

      if (
        typeof data.slug !== "string" ||
        !data.slug.trim()
      ) {
        return null;
      }

      const slug = data.slug.trim();

      return {
        url: `${SITE_URL}/blog/${encodeURIComponent(slug)}`,
        lastModified:
          getLastModified(data.updatedAt) ??
          getLastModified(data.publishedAt),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      };
    })
    .filter(
      (page): page is NonNullable<typeof page> => page !== null
    );

  // Unique category pages
  const uniqueCategories = [
    ...new Set(
      productSnapshot.docs
        .map((doc) => normalizeCategory(doc.data().category))
        .filter((category): category is string => category !== null)
    ),
  ];

  const categoryPages: MetadataRoute.Sitemap =
    uniqueCategories.map((category) => ({
      url: `${SITE_URL}/category/${encodeURIComponent(category)}`,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

  return [
    ...staticPages,
    ...productPages,
    ...categoryPages,
    ...blogPages,
  ];
}
