
import { NextResponse } from "next/server";
import { adminDb } from "../../lib/firebaseAdmin";

export const runtime = "nodejs";

function serializeDate(value: any) {
  if (value?.toDate) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  return null;
}

export async function GET() {
  try {
    const snapshot = await adminDb
      .collection("blogPosts")
      .where("status", "==", "published")
      .limit(50)
      .get();

    const posts = snapshot.docs.map((postDoc) => {
      const data = postDoc.data();

      return {
        id: postDoc.id,
        title: data.title || "",
        slug: data.slug || "",
        excerpt: data.excerpt || "",
        category: data.category || "",
        featuredImage: data.featuredImage || "",
        tags: Array.isArray(data.tags) ? data.tags : [],
        seoTitle: data.seoTitle || "",
        seoDescription: data.seoDescription || "",
        publishedAt: serializeDate(data.publishedAt),
      };
    });

    posts.sort((a, b) => {
      return (
        new Date(b.publishedAt || 0).getTime() -
        new Date(a.publishedAt || 0).getTime()
      );
    });

    return NextResponse.json({
      success: true,
      posts,
    });
  } catch (error) {
    console.error("PUBLIC BLOG API ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load blog posts." },
      { status: 500 }
    );
  }
}
