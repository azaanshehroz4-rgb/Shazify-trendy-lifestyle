
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminAuth } from "../../../lib/firebaseAdmin";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

async function verifyAdmin(req: Request) {
  const authorization = req.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7),
      true
    );

    if (decodedToken.email !== ADMIN_EMAIL) {
      return null;
    }

    return decodedToken;
  } catch {
    return null;
  }
}

function serializeDate(value: any) {
  return value?.toDate?.().toISOString() || null;
}

// GET: Load admin blog posts
export async function GET(req: Request) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const snapshot = await adminDb
      .collection("blogPosts")
      .orderBy("updatedAt", "desc")
      .limit(100)
      .get();

    const posts = snapshot.docs.map((postDoc) => {
      const data = postDoc.data();

      return {
        id: postDoc.id,
        ...data,
        createdAt: serializeDate(data.createdAt),
        updatedAt: serializeDate(data.updatedAt),
        publishedAt: serializeDate(data.publishedAt),
      };
    });

    return NextResponse.json({
      success: true,
      posts,
    });
  } catch (error) {
    console.error("ADMIN BLOG GET ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load blog posts." },
      { status: 500 }
    );
  }
}

// POST: Create a blog post
export async function POST(req: Request) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request data." },
        { status: 400 }
      );
    }

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const slug =
      typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";

    const excerpt =
      typeof body.excerpt === "string" ? body.excerpt.trim() : "";

    const content =
      typeof body.content === "string" ? body.content.trim() : "";

    const category =
      typeof body.category === "string" ? body.category.trim() : "";

    const featuredImage =
      typeof body.featuredImage === "string"
        ? body.featuredImage.trim()
        : "";

    const seoTitle =
      typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";

    const seoDescription =
      typeof body.seoDescription === "string"
        ? body.seoDescription.trim()
        : "";

    const status = body.status;

    const tags = Array.isArray(body.tags)
      ? body.tags
          .filter((tag: unknown) => typeof tag === "string")
          .map((tag: string) => tag.trim())
          .filter(Boolean)
      : [];

    if (!title || !slug || !excerpt || !content || !category) {
      return NextResponse.json(
        { error: "Title, slug, excerpt, content and category are required." },
        { status: 400 }
      );
    }

   if (
  title.length > 120 ||
  slug.length > 160 ||
  excerpt.length > 300 ||
  content.length > 50000 ||
  category.length > 60 ||
  seoTitle.length > 120 ||
  seoDescription.length > 300 ||
  tags.length > 10 ||
  tags.some((tag: string) => tag.length > 40)
)
    {
      return NextResponse.json(
        { error: "One or more blog fields exceed the allowed length." },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json(
        { error: "Please provide a valid URL slug." },
        { status: 400 }
      );
    }

    if (!["draft", "published"].includes(status)) {
      return NextResponse.json(
        { error: "Invalid blog post status." },
        { status: 400 }
      );
    }

    if (featuredImage) {
      try {
        const imageUrl = new URL(featuredImage);

        if (imageUrl.protocol !== "https:") {
          throw new Error("HTTPS required");
        }
      } catch {
        return NextResponse.json(
          { error: "Please provide a valid HTTPS featured image URL." },
          { status: 400 }
        );
      }
    }

    const duplicateSlug = await adminDb
      .collection("blogPosts")
      .where("slug", "==", slug)
      .limit(1)
      .get();

    if (!duplicateSlug.empty) {
      return NextResponse.json(
        { error: "This blog URL slug is already in use." },
        { status: 409 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc();

    await postRef.set({
      title,
      slug,
      excerpt,
      content,
      category,
      tags,
      featuredImage,
      seoTitle,
      seoDescription,
      status,
      author: admin.email,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      publishedAt:
        status === "published"
          ? FieldValue.serverTimestamp()
          : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Blog post created successfully.",
        postId: postRef.id,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADMIN BLOG POST ERROR:", error);

    return NextResponse.json(
      { error: "Unable to create blog post." },
      { status: 500 }
    );
  }
}

// PUT: Update, publish or unpublish a blog post
export async function PUT(req: Request) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request data." },
        { status: 400 }
      );
    }

    const postId =
      typeof body.postId === "string" ? body.postId.trim() : "";

    if (!postId || postId.includes("/")) {
      return NextResponse.json(
        { error: "A valid blog post ID is required." },
        { status: 400 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc(postId);
    const postSnapshot = await postRef.get();

    if (!postSnapshot.exists) {
      return NextResponse.json(
        { error: "Blog post not found." },
        { status: 404 }
      );
    }

    const currentPost = postSnapshot.data()!;

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const slug =
      typeof body.slug === "string"
        ? body.slug.trim().toLowerCase()
        : "";

    const excerpt =
      typeof body.excerpt === "string" ? body.excerpt.trim() : "";

    const content =
      typeof body.content === "string" ? body.content.trim() : "";

    const category =
      typeof body.category === "string" ? body.category.trim() : "";

    const featuredImage =
      typeof body.featuredImage === "string"
        ? body.featuredImage.trim()
        : "";

    const seoTitle =
      typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";

    const seoDescription =
      typeof body.seoDescription === "string"
        ? body.seoDescription.trim()
        : "";

    const status = body.status;

    const tags = Array.isArray(body.tags)
      ? body.tags
          .filter((tag: unknown) => typeof tag === "string")
          .map((tag: string) => tag.trim())
          .filter(Boolean)
      : [];

    if (!title || !slug || !excerpt || !content || !category) {
      return NextResponse.json(
        { error: "Title, slug, excerpt, content and category are required." },
        { status: 400 }
      );
    }

    if (
      title.length > 120 ||
      slug.length > 160 ||
      excerpt.length > 300 ||
      content.length > 50000 ||
      category.length > 60 ||
      seoTitle.length > 120 ||
      seoDescription.length > 300 ||
      tags.length > 10 ||
      tags.some((tag: string) => tag.length > 40)
    ) {
      return NextResponse.json(
        { error: "One or more blog fields exceed the allowed length." },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json(
        { error: "Please provide a valid URL slug." },
        { status: 400 }
      );
    }

    if (!["draft", "published"].includes(status)) {
      return NextResponse.json(
        { error: "Invalid blog post status." },
        { status: 400 }
      );
    }

    if (featuredImage) {
      try {
        const imageUrl = new URL(featuredImage);

        if (imageUrl.protocol !== "https:") {
          throw new Error("HTTPS required");
        }
      } catch {
        return NextResponse.json(
          { error: "Please provide a valid HTTPS featured image URL." },
          { status: 400 }
        );
      }
    }

    const duplicateSlug = await adminDb
      .collection("blogPosts")
      .where("slug", "==", slug)
      .get();

    const slugTaken = duplicateSlug.docs.some(
      (doc) => doc.id !== postId
    );

    if (slugTaken) {
      return NextResponse.json(
        { error: "This blog URL slug is already in use." },
        { status: 409 }
      );
    }
    const isPublished = status === "published";

    await postRef.update({
      title,
      slug,
      excerpt,
      content,
      category,
      tags,
      featuredImage,
      seoTitle,
      seoDescription,
      status,
      updatedAt: FieldValue.serverTimestamp(),
      publishedAt: isPublished
        ? currentPost.publishedAt || FieldValue.serverTimestamp()
        : null,
    });

    return NextResponse.json({
      success: true,
      message: "Blog post updated successfully.",
    });
  } catch (error) {
    console.error("ADMIN BLOG PUT ERROR:", error);

    return NextResponse.json(
      { error: "Unable to update blog post." },
      { status: 500 }
    );
  }
}

// DELETE: Delete a blog post
export async function DELETE(req: Request) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);

    const postId =
      body && typeof body.postId === "string"
        ? body.postId.trim()
        : "";

    if (!postId || postId.includes("/")) {
      return NextResponse.json(
        { error: "A valid blog post ID is required." },
        { status: 400 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc(postId);
    const postSnapshot = await postRef.get();

    if (!postSnapshot.exists) {
      return NextResponse.json(
        { error: "Blog post not found." },
        { status: 404 }
      );
    }

    await postRef.delete();

    return NextResponse.json({
      success: true,
      message: "Blog post deleted successfully.",
    });
  } catch (error) {
    console.error("ADMIN BLOG DELETE ERROR:", error);

    return NextResponse.json(
      { error: "Unable to delete blog post." },
      { status: 500 }
    );
  }
}
