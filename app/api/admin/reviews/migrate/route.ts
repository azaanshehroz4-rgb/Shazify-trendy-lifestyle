
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../../../lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

export async function POST(req: Request) {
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

    const snapshot = await adminDb
      .collection("reviews")
      .get();

    const eligibleReviews = snapshot.docs.filter((reviewDoc) => {
      const data = reviewDoc.data();

      return (
        (typeof data.userId === "string" && data.userId) ||
        (typeof data.email === "string" && data.email)
      );
    });

    // Read existing private documents before writing.
    const privateSnapshots = await Promise.all(
      eligibleReviews.map((reviewDoc) =>
        adminDb
          .collection("privateReviewData")
          .doc(reviewDoc.id)
          .get()
      )
    );
    // Safety check: stop migration if existing identity data conflicts.
let conflictCount = 0;

for (let i = 0; i < eligibleReviews.length; i++) {
  const publicData = eligibleReviews[i].data();
  const privateData = privateSnapshots[i].data() || {};

  const publicUserId =
    typeof publicData.userId === "string"
      ? publicData.userId
      : "";

  const publicEmail =
    typeof publicData.email === "string"
      ? publicData.email
      : "";

  const privateUserId =
    typeof privateData.userId === "string"
      ? privateData.userId
      : "";

  const privateEmail =
    typeof privateData.email === "string"
      ? privateData.email
      : "";

  const userIdConflict =
    Boolean(publicUserId && privateUserId) &&
    publicUserId !== privateUserId;

  const emailConflict =
    Boolean(publicEmail && privateEmail) &&
    publicEmail.toLowerCase() !== privateEmail.toLowerCase();

  if (userIdConflict || emailConflict) {
    conflictCount++;
  }
}

if (conflictCount > 0) {
  return NextResponse.json(
    {
      success: false,
      error: "Migration stopped because identity conflicts were detected.",
      conflictCount,
    },
    { status: 409 }
  );
}

    let migratedCount = 0;
    let preservedPrivateCount = 0;

    for (let i = 0; i < eligibleReviews.length; i += 200) {
      const batch = adminDb.batch();

      const chunk = eligibleReviews.slice(i, i + 200);

      for (const reviewDoc of chunk) {
        const index = i + chunk.indexOf(reviewDoc);
        const data = reviewDoc.data();
        const existingPrivateData =
          privateSnapshots[index].data() || {};

        const privateData: Record<string, string> = {};

        // Never overwrite existing private identity fields.
        if (
          typeof data.userId === "string" &&
          data.userId &&
          (
  typeof existingPrivateData.userId !== "string" ||
  !existingPrivateData.userId
)
        ) {
          privateData.userId = data.userId;
        }

        if (
          typeof data.email === "string" &&
          data.email &&
          (
  typeof existingPrivateData.email !== "string" ||
  !existingPrivateData.email
)
        ) {
          privateData.email = data.email;
        }

        const finalUserId =
  typeof existingPrivateData.userId === "string" &&
  existingPrivateData.userId
    ? existingPrivateData.userId
    : privateData.userId || "";

const finalEmail =
  typeof existingPrivateData.email === "string" &&
  existingPrivateData.email
    ? existingPrivateData.email
    : privateData.email || "";

if (!finalUserId && !finalEmail) {
  throw new Error(
    `Private identity validation failed for review: ${reviewDoc.id}`
  );
}

        const privateRef = adminDb
          .collection("privateReviewData")
          .doc(reviewDoc.id);

        if (Object.keys(privateData).length > 0) {
          batch.set(privateRef, privateData, { merge: true });
        } else {
          preservedPrivateCount++;
        }

        // Remove private identity from the public review.
        batch.update(reviewDoc.ref, {
          userId: FieldValue.delete(),
          email: FieldValue.delete(),
        });
      }

      await batch.commit();
      migratedCount += chunk.length;
    }

    return NextResponse.json({
      success: true,
      message: "Review privacy migration completed.",
      migratedCount,
      preservedPrivateCount,
      totalReviewsChecked: snapshot.size,
    });
  } catch (error) {
    console.error("REVIEW MIGRATION ERROR:", error);

    return NextResponse.json(
      { error: "Review migration failed." },
      { status: 500 }
    );
  }
}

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

    const snapshot = await adminDb
      .collection("reviews")
      .get();

    let eligibleCount = 0;
    let alreadyPrivateCount = 0;
    let missingUserIdCount = 0;
    let missingEmailCount = 0;
    let conflictCount = 0;

    for (const reviewDoc of snapshot.docs) {
      const publicData = reviewDoc.data();

      const publicUserId =
        typeof publicData.userId === "string"
          ? publicData.userId
          : "";

      const publicEmail =
        typeof publicData.email === "string"
          ? publicData.email
          : "";

      if (!publicUserId && !publicEmail) continue;

      eligibleCount++;

      const privateDoc = await adminDb
        .collection("privateReviewData")
        .doc(reviewDoc.id)
        .get();

      const privateData = privateDoc.data() || {};

      if (privateDoc.exists) {
        alreadyPrivateCount++;
      }

      const privateUserId =
        typeof privateData.userId === "string"
          ? privateData.userId
          : "";

      const privateEmail =
        typeof privateData.email === "string"
          ? privateData.email
          : "";

      if (!privateUserId && publicUserId) {
        missingUserIdCount++;
      }

      if (!privateEmail && publicEmail) {
        missingEmailCount++;
      }

      const userIdConflict =
        Boolean(privateUserId && publicUserId) &&
        privateUserId !== publicUserId;

      const emailConflict =
        Boolean(privateEmail && publicEmail) &&
        privateEmail.toLowerCase() !== publicEmail.toLowerCase();

      if (userIdConflict || emailConflict) {
        conflictCount++;
      }
    }

    return NextResponse.json({
      success: true,
      readOnly: true,
      totalReviews: snapshot.size,
      eligibleCount,
      alreadyPrivateCount,
      missingUserIdCount,
      missingEmailCount,
      conflictCount,
      safeToMigrate: conflictCount === 0,
    });
  } catch (error) {
    console.error("REVIEW MIGRATION PREVIEW ERROR:", error);

    return NextResponse.json(
      { error: "Unable to preview review migration." },
      { status: 500 }
    );
  }
}
