
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../lib/firebaseAdmin";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Please log in to view your return requests." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7)
    );

    // Fetch only this customer's requests
    const snapshot = await adminDb
      .collection("returnRequests")
      .where("userId", "==", decodedToken.uid)
      .limit(100)
      .get();

   const currentTime = Date.now();
   const requests = snapshot.docs.map((doc) => {
  const data = doc.data();
  const savedInstructions = data.returnInstructions;

  return {
    id: doc.id,
    orderId: data.orderId || "",
    reason: data.reason || "",
    description: data.description || "",
    status: data.status || "Pending",
    adminNote: data.adminNote || "",
    instructionsSent: data.instructionsSent === true,

    
    deadlineExpired: (() => {
  const deadline = savedInstructions?.deadline || "";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    return false;
  }

  const deadlineEnd = new Date(
    `${deadline}T23:59:59+05:00`
  ).getTime();

  return currentTime > deadlineEnd;
})(),

    returnInstructions: savedInstructions
      ? {
          returnType: savedInstructions.returnType || "",
          returnMethod: savedInstructions.returnMethod || "",
          courierName: savedInstructions.courierName || "",
          returnAddress: savedInstructions.returnAddress || "",
          instructions: savedInstructions.instructions || "",
          deadline: savedInstructions.deadline || "",
          trackingNumber: savedInstructions.trackingNumber || "",
          sentAt:
            savedInstructions.sentAt?.toDate?.().toISOString() ||
            null,
        }
      : null,

    createdAt:
      data.createdAt?.toDate?.().toISOString() || null,

    reviewedAt:
      data.reviewedAt?.toDate?.().toISOString() || null,
  };
});

    requests.sort((a, b) => {
      return (
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
      );
    });

    return NextResponse.json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error("MY RETURN REQUESTS ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load your return requests." },
      { status: 500 }
    );
  }
}
