
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminAuth } from "../../../../lib/firebaseAdmin";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

function cleanString(value: unknown, maxLength: number) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

async function verifyAdmin(req: Request) {
  const authorization = req.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token, true);

    if (
      decoded.email !== ADMIN_EMAIL ||
      decoded.email_verified !== true
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await verifyAdmin(req);

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (
  typeof id !== "string" ||
  !/^[A-Za-z0-9_-]{1,150}$/.test(id)
) {
  return NextResponse.json(
    { success: false, message: "Invalid order ID." },
    { status: 400 }
  );
}

   let body: Record<string, unknown>;

try {
  const parsedBody: unknown = await req.json();

  if (
    !parsedBody ||
    typeof parsedBody !== "object" ||
    Array.isArray(parsedBody)
  ) {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 }
    );
  }

  body = parsedBody as Record<string, unknown>;
} catch {
  return NextResponse.json(
    { success: false, message: "Invalid JSON request body." },
    { status: 400 }
  );
}
    const orderRef = adminDb.collection("orders").doc(id);
    const action = cleanString(body.action, 30);

    // Cancellation and stock restoration must happen together.
    if (action === "cancel") {
      const cancellationReason = cleanString(
        body.cancellationReason,
        500
      );

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const orderSnapshot = await transaction.get(orderRef);

          if (!orderSnapshot.exists) {
            return {
              ok: false as const,
              status: 404,
              message: "Order not found.",
            };
          }

          const order = orderSnapshot.data();

          if (order?.status === "Cancelled") {
            return {
              ok: false as const,
              status: 409,
              message: "This order has already been cancelled.",
            };
          }

          if (
            order?.status !== "Pending" &&
            order?.status !== "Processing"
          ) {
            return {
              ok: false as const,
              status: 409,
              message: "Only Pending or Processing orders can be cancelled.",
            };
          }

          if (
            !Array.isArray(order.products) ||
            order.products.length === 0
          ) {
            return {
              ok: false as const,
              status: 409,
              message: "Order product information is invalid.",
            };
}
const shouldRestoreStock = order.stockDeducted === true;
if (order.stockRestored === true) {
  return {
    ok: false as const,
    status: 409,
    message: "Stock has already been restored for this order.",
  };
}
if (shouldRestoreStock) {
  if (
    !Array.isArray(order.products) ||
    order.products.length === 0
  ) {
    return {
      ok: false as const,
      status: 409,
      message: "Order product information is invalid.",
    };
  }
  // Aggregate quantities in case the same product appears twice.
  const quantities = new Map<string, number>();
  for (const item of order.products) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,150}$/.test(item.id) ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    ) {
      return {
        ok: false as const,
        status: 409,
        message: "Order contains invalid product quantities.",
      };
    }
    const quantity =
      (quantities.get(item.id) || 0) + item.quantity;

    if (quantity > 99) {
      return {
        ok: false as const,
        status: 409,
        message: "Order product quantity is invalid.",
      };
    }

    quantities.set(item.id, quantity);
  }

  // Read every product before writing.
  const productIds = Array.from(quantities.keys());

  const productRefs = productIds.map((productId) =>
    adminDb.collection("products").doc(productId)
  );

  const productSnapshots = await Promise.all(
    productRefs.map((ref) => transaction.get(ref))
  );

  const stockUpdates: Array<{
    ref: (typeof productRefs)[number];
    newStock: number;
  }> = [];

  for (let index = 0; index < productSnapshots.length; index++) {
    const productSnapshot = productSnapshots[index];
    const productId = productIds[index];
    const quantity = quantities.get(productId)!;

    if (!productSnapshot.exists) {
      return {
        ok: false as const,
        status: 409,
        message: "A product is missing. Stock could not be restored.",
      };
    }

    const product = productSnapshot.data();
    const currentStock = product?.stock;

    if (
      typeof currentStock !== "number" ||
      !Number.isSafeInteger(currentStock) ||
      currentStock < 0 ||
      currentStock + quantity > Number.MAX_SAFE_INTEGER
    ) {
      return {
        ok: false as const,
        status: 409,
        message: "Product stock information is invalid.",
      };
    }

    stockUpdates.push({
      ref: productRefs[index],
      newStock: currentStock + quantity,
    });
  }

  // All reads are complete. Restore stock atomically.
  for (const update of stockUpdates) {
    transaction.update(update.ref, {
      stock: update.newStock,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
}


          transaction.update(orderRef, {
            status: "Cancelled",
            cancelledAt: FieldValue.serverTimestamp(),
            cancelledBy: admin.email,
            cancelledByUid: admin.uid,
            cancellationReason,
            stockRestored: shouldRestoreStock,
            stockRestorationStatus: shouldRestoreStock
            ? "Restored"
            : "Not Required - Legacy Order",
            updatedAt: FieldValue.serverTimestamp(),
          });

          return {
            ok: true as const,
            message: "Order cancelled and stock restored successfully.",
          };
        }
      );

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: result.status }
        );
      }

      return NextResponse.json({
        success: true,
        message: result.message,
      });
    }

    // Other admin actions are handled separately.
    if (action === "updateStatus") {
      const status = cleanString(body.status, 30);
      const allowedStatuses = [
        "Pending",
        "Processing",
        "Shipped",
        "Delivered",
      ];

      if (!allowedStatuses.includes(status)) {
        return NextResponse.json(
          { success: false, message: "Invalid order status." },
          { status: 400 }
        );
      }

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const snapshot = await transaction.get(orderRef);

          if (!snapshot.exists) {
            return { ok: false as const, status: 404, message: "Order not found." };
          }

         const currentStatus = snapshot.data()?.status;

const allowedTransitions: Record<string, string[]> = {
  Pending: ["Processing"],
  Processing: ["Pending", "Shipped"],
  Shipped: ["Delivered"],
  Delivered: [],
  Cancelled: [],
};

if (
  typeof currentStatus !== "string" ||
  !allowedTransitions[currentStatus]?.includes(status)
) {
  return {
    ok: false as const,
    status: 409,
    message: `Order cannot transition from ${currentStatus || "Unknown"} to ${status}.`,
  };
}

// Prevent active orders from using products being deleted.
if (["Pending", "Processing", "Shipped"].includes(status)) {
  const products = snapshot.data()?.products;

  if (!Array.isArray(products) || products.length === 0) {
    return {
      ok: false as const,
      status: 409,
      message: "Order product information is invalid.",
    };
  }

  const productIds = new Set<string>();

  for (const item of products) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(item.id)
    ) {
      return {
        ok: false as const,
        status: 409,
        message: "Order contains invalid product information.",
      };
    }

    productIds.add(item.id);
  }

  const productRefs = Array.from(productIds).map((productId) =>
    adminDb.collection("products").doc(productId)
  );

  const productSnapshots = await Promise.all(
    productRefs.map((ref) => transaction.get(ref))
  );

  if (
    productSnapshots.some(
      (productSnapshot) =>
        !productSnapshot.exists ||
        productSnapshot.data()?.deleting === true
    )
  ) {
    return {
      ok: false as const,
      status: 409,
      message: "An order product is being deleted or is unavailable.",
    };
  }
}

          const updates: Record<string, unknown> = {
            status,
            updatedAt: FieldValue.serverTimestamp(),
          };

          if (
            status === "Delivered" &&
            !snapshot.data()?.deliveredAt
          ) {
            updates.deliveredAt = FieldValue.serverTimestamp();
          }

          transaction.update(orderRef, updates);

          return { ok: true as const };
        }
      );

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: result.status }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Order status updated successfully.",
      });
    }

    if (action === "updateTracking") {
      const trackingNumber = cleanString(body.trackingNumber, 100);
      const courier = cleanString(body.courier, 100);

      if (!trackingNumber || !courier) {
        return NextResponse.json(
          { success: false, message: "Tracking number and courier are required." },
          { status: 400 }
        );
      }

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const snapshot = await transaction.get(orderRef);

          if (!snapshot.exists) {
            return { ok: false as const, status: 404, message: "Order not found." };
          }

        const currentStatus = snapshot.data()?.status;

if (currentStatus === "Cancelled" || currentStatus === "Delivered") {
  return {
    ok: false as const,
    status: 409,
    message: "Tracking cannot be updated for cancelled or delivered orders.",
  };
}

          transaction.update(orderRef, {
            trackingNumber,
            courier,
            updatedAt: FieldValue.serverTimestamp(),
          });

          return { ok: true as const };
        }
      );

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: result.status }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Tracking information updated successfully.",
      });
    }

    return NextResponse.json(
      { success: false, message: "Invalid admin action." },
      { status: 400 }
    );
  } catch (error) {
    console.error("ADMIN ORDER API ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Unable to process order update." },
      { status: 500 }
    );
  }
}
