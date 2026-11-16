
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../../lib/firebaseAdmin";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

export async function GET(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7)
    );

    if (decodedToken.email !== ADMIN_EMAIL) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const [reviewSnapshot, productSnapshot] = await Promise.all([
      adminDb.collection("reviews").get(),
      adminDb.collection("products").get(),
    ]);

    const productIds = new Set(
      productSnapshot.docs.map((productDoc) => productDoc.id)
    );

    const reviews = reviewSnapshot.docs.map((reviewDoc) => {
      const review = reviewDoc.data();

      // Private customer identity is not needed in the admin response.
      const {
        userId,
        email,
        ...publicReview
      } = review;

      return {
        id: reviewDoc.id,
        ...publicReview,
        productExists: review.productId
          ? productIds.has(review.productId)
          : false,
        createdAt: review.createdAt?.toDate
          ? review.createdAt.toDate().toISOString()
          : null,
      };
    });

    return NextResponse.json({
      success: true,
      reviews,
    });
  } catch (error) {
    console.error("ADMIN REVIEWS API ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load reviews." },
      { status: 500 }
    );
  }
}
