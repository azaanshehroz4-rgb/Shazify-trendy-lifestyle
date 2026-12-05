
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminAuth } from "../../../lib/firebaseAdmin";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

const ALLOWED_CATEGORIES = [
  "Home & Living",
  "Fashion & Style",
  "Beauty & Care",
  "Shopping Guides",
];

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

    if (
      decodedToken.email !== ADMIN_EMAIL ||
      decodedToken.email_verified !== true
    ) {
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

function isValidImageKitUrl(value: string) {
  if (!value) return true;

  try {
    const imageUrl = new URL(value);

    return (
      imageUrl.protocol === "https:" &&
      imageUrl.hostname === "ik.imagekit.io" &&
      !imageUrl.username &&
      !imageUrl.password &&
      imageUrl.pathname.length > 1
    );
  } catch {
    return false;
  }
}

function parseTags(rawTags: unknown): string[] | null {
  if (
    !Array.isArray(rawTags) ||
    rawTags.length > 10 ||
    rawTags.some(
      (tag: unknown) =>
        typeof tag !== "string" || tag.trim().length > 40
    )
  ) {
    return null;
  }

  const tags: string[] = [];
  const seenTags = new Set<string>();

  for (const rawTag of rawTags) {
    const tag = rawTag.trim();

    if (!tag) continue;

    const normalizedTag = tag.toLowerCase();

    if (!seenTags.has(normalizedTag)) {
      seenTags.add(normalizedTag);
      tags.push(tag);
    }
  }

  return tags;
}

function isValidSlug(slug: string) {
  return (
    slug.length <= 160 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  );
}

function isValidPostId(postId: string) {
  return /^[A-Za-z0-9_-]{1,150}$/.test(postId);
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
        title: data.title,
        slug: data.slug,
        excerpt: data.excerpt,
        content: data.content,
        category: data.category,
        tags: data.tags,
        featuredImage: data.featuredImage,
        contentImage: data.contentImage || "",
        seoTitle: data.seoTitle,
        seoDescription: data.seoDescription,
        status: data.status,
        author: data.author,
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

    const contentImage =
      typeof body.contentImage === "string"
        ? body.contentImage.trim()
        : "";

    const seoTitle =
      typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";

    const seoDescription =
      typeof body.seoDescription === "string"
        ? body.seoDescription.trim()
        : "";

    const status = body.status;

    const tags = parseTags(
      body.tags === undefined ? [] : body.tags
    );

    if (tags === null) {
      return NextResponse.json(
        {
          error:
            "Invalid blog tags. Maximum 10 tags are allowed, with 40 characters each.",
        },
        { status: 400 }
      );
    }

    if (!title || !slug || !excerpt || !content || !category) {
      return NextResponse.json(
        {
          error:
            "Title, slug, excerpt, content and category are required.",
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_CATEGORIES.includes(category)) {
      return NextResponse.json(
        { error: "Invalid blog post category." },
        { status: 400 }
      );
    }

    if (
      title.length > 120 ||
      excerpt.length > 300 ||
      content.length > 50000 ||
      category.length > 60 ||
      seoTitle.length > 120 ||
      seoDescription.length > 300 ||
      tags.length > 10 ||
      tags.some((tag) => tag.length > 40)
    ) {
      return NextResponse.json(
        { error: "One or more blog fields exceed the allowed length." },
        { status: 400 }
      );
    }

    if (!isValidSlug(slug)) {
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

    if (!isValidImageKitUrl(featuredImage)) {
      return NextResponse.json(
        { error: "Please provide a valid ImageKit featured image URL." },
        { status: 400 }
      );
    }

    if (!isValidImageKitUrl(contentImage)) {
      return NextResponse.json(
        { error: "Please provide a valid ImageKit content image URL." },
        { status: 400 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc();
    const slugLockRef = adminDb.collection("blogSlugLocks").doc(slug);

    const created = await adminDb.runTransaction(async (transaction) => {
      const duplicateQuery = adminDb
        .collection("blogPosts")
        .where("slug", "==", slug)
        .limit(1);

      const slugLockSnapshot = await transaction.get(slugLockRef);
      const duplicateSlug = await transaction.get(duplicateQuery);

      if (slugLockSnapshot.exists || !duplicateSlug.empty) {
        return false;
      }

      transaction.create(postRef, {
        title,
        slug,
        excerpt,
        content,
        category,
        tags,
        featuredImage,
        contentImage,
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

      transaction.create(slugLockRef, {
        postId: postRef.id,
        slug,
        createdAt: FieldValue.serverTimestamp(),
      });

      return true;
    });

    if (!created) {
      return NextResponse.json(
        { error: "This blog URL slug is already in use." },
        { status: 409 }
      );
    }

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

    if (!isValidPostId(postId)) {
      return NextResponse.json(
        { error: "A valid blog post ID is required." },
        { status: 400 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc(postId);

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

    const seoTitle =
      typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";

    const seoDescription =
      typeof body.seoDescription === "string"
        ? body.seoDescription.trim()
        : "";

    const status = body.status;

    const tags = parseTags(
      body.tags === undefined ? [] : body.tags
    );

    if (tags === null) {
      return NextResponse.json(
        {
          error:
            "Invalid blog tags. Maximum 10 tags are allowed, with 40 characters each.",
        },
        { status: 400 }
      );
    }

    if (!title || !slug || !excerpt || !content || !category) {
      return NextResponse.json(
        {
          error:
            "Title, slug, excerpt, content and category are required.",
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_CATEGORIES.includes(category)) {
      return NextResponse.json(
        { error: "Invalid blog post category." },
        { status: 400 }
      );
    }

    if (
      title.length > 120 ||
      excerpt.length > 300 ||
      content.length > 50000 ||
      category.length > 60 ||
      seoTitle.length > 120 ||
      seoDescription.length > 300 ||
      tags.length > 10 ||
      tags.some((tag) => tag.length > 40)
    ) {
      return NextResponse.json(
        { error: "One or more blog fields exceed the allowed length." },
        { status: 400 }
      );
    }

    if (!isValidSlug(slug)) {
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

    const newSlugLockRef = adminDb
      .collection("blogSlugLocks")
      .doc(slug);

    const isPublished = status === "published";

    const result = await adminDb.runTransaction(async (transaction) => {
      const freshPostSnapshot = await transaction.get(postRef);

      if (!freshPostSnapshot.exists) {
        return {
          ok: false as const,
          status: 404,
          message: "Blog post not found.",
        };
      }

      const freshPost = freshPostSnapshot.data()!;

      const featuredImage =
        body.featuredImage === undefined
          ? typeof freshPost.featuredImage === "string"
            ? freshPost.featuredImage
            : ""
          : typeof body.featuredImage === "string"
            ? body.featuredImage.trim()
            : null;

      const contentImage =
        body.contentImage === undefined
          ? typeof freshPost.contentImage === "string"
            ? freshPost.contentImage
            : ""
          : typeof body.contentImage === "string"
            ? body.contentImage.trim()
            : null;

      if (featuredImage === null || !isValidImageKitUrl(featuredImage)) {
        return {
          ok: false as const,
          status: 400,
          message: "Please provide a valid ImageKit featured image URL.",
        };
      }

      if (contentImage === null || !isValidImageKitUrl(contentImage)) {
        return {
          ok: false as const,
          status: 400,
          message: "Please provide a valid ImageKit content image URL.",
        };
      }

      const oldSlug =
        typeof freshPost.slug === "string" ? freshPost.slug : "";

      const newSlugLockSnapshot = await transaction.get(newSlugLockRef);

      const duplicateQuery = adminDb
        .collection("blogPosts")
        .where("slug", "==", slug);

      const duplicateSlug = await transaction.get(duplicateQuery);

      const oldSlugLockRef = oldSlug
        ? adminDb.collection("blogSlugLocks").doc(oldSlug)
        : null;

      const oldSlugLockSnapshot =
        oldSlug && oldSlug !== slug
          ? await transaction.get(oldSlugLockRef!)
          : null;

      const slugTaken = duplicateSlug.docs.some(
        (doc) => doc.id !== postId
      );

      if (
        slugTaken ||
        (newSlugLockSnapshot.exists &&
          newSlugLockSnapshot.data()?.postId !== postId)
      ) {
        return {
          ok: false as const,
          status: 409,
          message: "This blog URL slug is already in use.",
        };
      }

      transaction.update(postRef, {
        title,
        slug,
        excerpt,
        content,
        category,
        tags,
        featuredImage,
        contentImage,
        seoTitle,
        seoDescription,
        status,
        updatedAt: FieldValue.serverTimestamp(),
        publishedAt: isPublished
          ? freshPost.publishedAt || FieldValue.serverTimestamp()
          : null,
      });

      if (!newSlugLockSnapshot.exists) {
        transaction.create(newSlugLockRef, {
          postId,
          slug,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      if (
        oldSlug &&
        oldSlug !== slug &&
        oldSlugLockSnapshot?.exists &&
        oldSlugLockSnapshot.data()?.postId === postId
      ) {
        transaction.delete(oldSlugLockRef!);
      }

      return { ok: true as const };
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: result.status }
      );
    }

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

    if (!isValidPostId(postId)) {
      return NextResponse.json(
        { error: "A valid blog post ID is required." },
        { status: 400 }
      );
    }

    const postRef = adminDb.collection("blogPosts").doc(postId);

    const result = await adminDb.runTransaction(async (transaction) => {
      const postSnapshot = await transaction.get(postRef);

      if (!postSnapshot.exists) {
        return {
          ok: false as const,
          status: 404,
          message: "Blog post not found.",
        };
      }

      const postData = postSnapshot.data();
      const slug =
        typeof postData?.slug === "string" ? postData.slug : "";

      const slugLockRef = slug
        ? adminDb.collection("blogSlugLocks").doc(slug)
        : null;

      const slugLockSnapshot = slugLockRef
        ? await transaction.get(slugLockRef)
        : null;

      transaction.delete(postRef);

      if (
        slugLockRef &&
        slugLockSnapshot?.exists &&
        slugLockSnapshot.data()?.postId === postId
      ) {
        transaction.delete(slugLockRef);
      }

      return { ok: true as const };
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: result.status }
      );
    }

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
