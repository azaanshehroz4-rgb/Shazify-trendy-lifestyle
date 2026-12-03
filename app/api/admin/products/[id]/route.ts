
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../../../lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

async function verifyAdmin(req: Request) {
  const authorization = req.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Unauthorized");
  }

 const token = authorization.slice(7);

let decoded;

try {
  decoded = await adminAuth.verifyIdToken(token, true);
} catch {
  throw new Error("Unauthorized");
}

  if (
    decoded.email !== ADMIN_EMAIL ||
    decoded.email_verified !== true
  ) {
    throw new Error("Forbidden");
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  let productRef:
    | FirebaseFirestore.DocumentReference
    | null = null;

  let lockAcquired = false;

 const releaseLock = async (): Promise<boolean> => {
  if (!productRef || !lockAcquired) return false;

  try {
    await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(productRef!);

      if (
        snapshot.exists &&
        snapshot.data()?.deleting === true
      ) {
        transaction.update(productRef!, {
          deleting: false,
          deletingAt: FieldValue.delete(),
        });
      }
    });

    return true;
  } catch (error) {
    console.error("Product deletion lock release failed:", error);
    return false;
  }
};

  try {
    await verifyAdmin(req);

    const { id } = await context.params;

    if (
      typeof id !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(id)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid product ID." },
        { status: 400 }
      );
    }

    productRef = adminDb.collection("products").doc(id);

    const privateRef = adminDb
      .collection("privateProductData")
      .doc(id);

    const lockResult = await adminDb.runTransaction(
      async (transaction) => {
        const snapshot = await transaction.get(productRef!);

        if (!snapshot.exists) return "missing";

        if (snapshot.data()?.deleting === true) {
          return "locked";
        }

        transaction.update(productRef!, {
          deleting: true,
          deletingAt: FieldValue.serverTimestamp(),
        });

        return "acquired";
      }
    );

    if (lockResult === "missing") {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 }
      );
    }

    if (lockResult === "locked") {
      return NextResponse.json(
        {
          success: false,
          message: "This product is already being deleted.",
        },
        { status: 409 }
      );
    }

    lockAcquired = true;

    const activeStatuses = [
      "Pending",
      "Processing",
      "Shipped",
    ];

    for (const status of activeStatuses) {
      const ordersSnapshot = await adminDb
        .collection("orders")
        .where("status", "==", status)
        .get();

      const isReferenced = ordersSnapshot.docs.some(
        (orderDoc) => {
          const orderProducts = orderDoc.data().products;

          if (!Array.isArray(orderProducts)) return false;

          return orderProducts.some(
            (item: { id?: unknown }) => item?.id === id
          );
        }
      );

     if (isReferenced) {
  const released = await releaseLock();

  if (!released) {
    throw new Error("Unable to release product deletion lock.");
  }

  lockAcquired = false;

  return NextResponse.json(
    {
      success: false,
      message:
        `This product cannot be deleted because it belongs to an order with status ${status}.`,
    },
    { status: 409 }
  );
}
    }

    await adminDb.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(productRef!);

      if (!snapshot.exists) {
        throw new Error("Product not found.");
      }

      if (snapshot.data()?.deleting !== true) {
        throw new Error("Product deletion lock was lost.");
      }

      transaction.delete(productRef!);
      transaction.delete(privateRef);
    });

    lockAcquired = false;

    return NextResponse.json({
      success: true,
      message: "Product deleted successfully.",
    });
  } catch (error) {
    await releaseLock();

    console.error("Admin product deletion error:", error);

    const message =
      error instanceof Error ? error.message : "";

    const status =
      message === "Unauthorized"
        ? 401
        : message === "Forbidden"
          ? 403
          : message === "Product not found."
            ? 404
            : 500;

    return NextResponse.json(
      {
        success: false,
        message:
          status === 401
            ? "Please login as admin."
            : status === 403
              ? "Admin access denied."
              : status === 404
                ? "Product not found."
                : "Unable to delete product.",
      },
      { status }
    );
  }
}
