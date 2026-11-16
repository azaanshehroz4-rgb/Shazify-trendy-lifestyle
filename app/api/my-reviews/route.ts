
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../lib/firebaseAdmin";

export const runtime = "nodejs";

export async function GET(req: Request) {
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

    const privateSnapshot = await adminDb
      .collection("privateReviewData")
      .where("userId", "==", decodedToken.uid)
      .get();

    const reviews = await Promise.all(
      privateSnapshot.docs.map(async (privateDoc) => {
        const reviewSnapshot = await adminDb
          .collection("reviews")
          .doc(privateDoc.id)
          .get();

        if (!reviewSnapshot.exists) {
          return null;
        }

        const data = reviewSnapshot.data()!;

        return {
          id: reviewSnapshot.id,
          ...data,
          isOwner: true,
          createdAt: data.createdAt?.toDate
            ? data.createdAt.toDate().toISOString()
            : null,
        };
      })
    );

    return NextResponse.json({
      success: true,
      reviews: reviews.filter(Boolean),
    });
  } catch (error) {
    console.error("MY REVIEWS API ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load your reviews." },
      { status: 500 }
    );
  }
}
