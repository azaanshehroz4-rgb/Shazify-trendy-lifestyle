
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";


export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = String(
      searchParams.get("productId") || ""
    ).trim();

    if (
      !productId ||
      productId.includes("/") ||
      productId.length > 200
    ) {
      return NextResponse.json(
        { error: "Valid product ID is required." },
        { status: 400 }
      );
    }

    let currentUserId: string | null = null;

    const authorization = req.headers.get("authorization");

    if (authorization) {
      if (!authorization.startsWith("Bearer ")) {
        return NextResponse.json(
          { error: "Invalid authorization." },
          { status: 401 }
        );
      }

      const decodedToken = await adminAuth.verifyIdToken(
        authorization.slice(7)
      );

      currentUserId = decodedToken.uid;
    }

    const snapshot = await adminDb
      .collection("reviews")
      .where("productId", "==", productId)
      .limit(100)
      .get();

    const reviews = await Promise.all(
      snapshot.docs.map(async (reviewDoc) => {
        const data = reviewDoc.data();

        const privateSnapshot = await adminDb
          .collection("privateReviewData")
          .doc(reviewDoc.id)
          .get();

        const privateData = privateSnapshot.data();

        const ownerId =
          privateData?.userId || data.userId || null;

        // Never return private email or userId
        const {
          userId,
          email,
          ...publicData
        } = data;

        return {
          id: reviewDoc.id,
          ...publicData,
          isOwner:
            currentUserId !== null &&
            ownerId === currentUserId,
          createdAt:
            data.createdAt?.toDate?.().toISOString() || null,
        };
      })
    );

    return NextResponse.json({
      success: true,
      reviews,
    });
  } catch (error) {
    console.error("REVIEWS FETCH ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load reviews." },
      { status: 500 }
    );
  }
}


export async function POST(req: Request) {
  try {
    // Verify customer login token
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Please login first." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7)
    );

    const body = await req.json();

    const productId = String(body.productId || "").trim();
    const reviewName = String(body.name || "").trim();
    const comment = String(body.comment || "").trim();
    const rating = Number(body.rating);

    // Validate review fields
    if (
      !productId ||
      productId.includes("/") ||
      productId.length > 200 ||
      !reviewName ||
      !comment ||
      reviewName.length > 100 ||
      comment.length > 3000 ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return NextResponse.json(
        { error: "Please provide valid review details." },
        { status: 400 }
      );
    }

    // Verify that the product exists
    const productSnapshot = await adminDb
      .collection("products")
      .doc(productId)
      .get();

    if (!productSnapshot.exists) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    const productData = productSnapshot.data()!;

    // Create separate public and private documents
    const reviewRef = adminDb.collection("reviews").doc();

    const privateReviewRef = adminDb
      .collection("privateReviewData")
      .doc(reviewRef.id);

    const batch = adminDb.batch();

    // Public review: no email or userId
    batch.set(reviewRef, {
      productId,
      productName: String(productData.name || "Product"),
      name: reviewName,
      rating,
      comment,
      createdAt: FieldValue.serverTimestamp(),
      verifiedPurchase: false,
    });

    // Private customer identity
    batch.set(privateReviewRef, {
      userId: decodedToken.uid,
      email: decodedToken.email || null,
      createdAt: FieldValue.serverTimestamp(),
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: "Review submitted successfully.",
      reviewId: reviewRef.id,
    });
  } catch (error) {
    console.error("REVIEW SUBMISSION ERROR:", error);

    return NextResponse.json(
      { error: "Unable to submit review." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Please login first." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7)
    );

    const body = await req.json();
    const reviewId = String(body.reviewId || "").trim();

    if (!reviewId || reviewId.includes("/") || reviewId.length > 200) {
      return NextResponse.json(
        { error: "Invalid review ID." },
        { status: 400 }
      );
    }

    const reviewRef = adminDb.collection("reviews").doc(reviewId);
    const privateRef = adminDb
      .collection("privateReviewData")
      .doc(reviewId);

    const [reviewSnapshot, privateSnapshot] = await Promise.all([
      reviewRef.get(),
      privateRef.get(),
    ]);

    if (!reviewSnapshot.exists) {
      return NextResponse.json(
        { error: "Review not found." },
        { status: 404 }
      );
    }

    const reviewData = reviewSnapshot.data()!;
    const privateData = privateSnapshot.data();

    const isAdmin =
      decodedToken.email === "shazifyofficial@gmail.com";

    // Support both new private records and old reviews
    const ownerId =
      privateData?.userId || reviewData.userId;

    if (!isAdmin && ownerId !== decodedToken.uid) {
      return NextResponse.json(
        { error: "You can only delete your own review." },
        { status: 403 }
      );
    }

    const batch = adminDb.batch();

    batch.delete(reviewRef);

    if (privateSnapshot.exists) {
      batch.delete(privateRef);
    }

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: "Review deleted successfully.",
    });
  } catch (error) {
    console.error("REVIEW DELETE ERROR:", error);

    return NextResponse.json(
      { error: "Unable to delete review." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Please login first." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7)
    );

    const body = await req.json();

    const reviewId = String(body.reviewId || "").trim();
    const comment = String(body.comment || "").trim();

    if (
      !reviewId ||
      reviewId.includes("/") ||
      reviewId.length > 200 ||
      !comment ||
      comment.length > 3000
    ) {
      return NextResponse.json(
        { error: "Please provide valid review details." },
        { status: 400 }
      );
    }

    const reviewRef = adminDb.collection("reviews").doc(reviewId);

    const privateRef = adminDb
      .collection("privateReviewData")
      .doc(reviewId);

    const [reviewSnapshot, privateSnapshot] = await Promise.all([
      reviewRef.get(),
      privateRef.get(),
    ]);

    if (!reviewSnapshot.exists) {
      return NextResponse.json(
        { error: "Review not found." },
        { status: 404 }
      );
    }

    const reviewData = reviewSnapshot.data()!;
    const privateData = privateSnapshot.data();

    // Support new private records and old reviews
    const ownerId =
      privateData?.userId || reviewData.userId;

    if (ownerId !== decodedToken.uid) {
      return NextResponse.json(
        { error: "You can only edit your own review." },
        { status: 403 }
      );
    }

    await reviewRef.update({
      comment,
    });

    return NextResponse.json({
      success: true,
      message: "Review updated successfully.",
    });

  } catch (error) {
    console.error("REVIEW UPDATE ERROR:", error);

    return NextResponse.json(
      { error: "Unable to update review." },
      { status: 500 }
    );
  }
}

