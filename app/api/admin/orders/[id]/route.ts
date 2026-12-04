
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

type OrderProduct = {
  id: string;
  quantity: number;
  selectedSize?: string;
};

type ProductStockUpdate = {
  ref: FirebaseFirestore.DocumentReference;
  stock: number;
  sizes?: Array<{ name: string; stock: number }>;
};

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

    // Cancellation and stock restoration happen atomically.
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
              message:
                "Only Pending or Processing orders can be cancelled.",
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

          const shouldRestoreStock =
            order.stockDeducted === true;

          if (order.stockRestored === true) {
            return {
              ok: false as const,
              status: 409,
              message:
                "Stock has already been restored for this order.",
            };
          }

          const stockUpdates: ProductStockUpdate[] = [];

          if (shouldRestoreStock) {
            // Aggregate quantities by product and selected size.
            const quantities = new Map<
              string,
              Map<string | null, number>
            >();

            for (const item of order.products as OrderProduct[]) {
              if (
                !item ||
                typeof item.id !== "string" ||
                !/^[A-Za-z0-9_-]{1,150}$/.test(item.id) ||
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 99
              ) {
                return {
                  ok: false as const,
                  status: 409,
                  message:
                    "Order contains invalid product quantities.",
                };
              }

              let selectedSize: string | null = null;

              if (item.selectedSize !== undefined) {
                if (
                  typeof item.selectedSize !== "string" ||
                  !item.selectedSize.trim() ||
                  item.selectedSize.trim().length > 30
                ) {
                  return {
                    ok: false as const,
                    status: 409,
                    message:
                      "Order contains invalid size information.",
                  };
                }

                selectedSize = item.selectedSize.trim();
              }

              if (!quantities.has(item.id)) {
                quantities.set(item.id, new Map());
              }

              const productQuantities = quantities.get(item.id)!;
              const newQuantity =
                (productQuantities.get(selectedSize) || 0) +
                item.quantity;

              if (newQuantity > 99) {
                return {
                  ok: false as const,
                  status: 409,
                  message:
                    "Order product quantity is invalid.",
                };
              }

              productQuantities.set(
                selectedSize,
                newQuantity
              );
            }

            // Read every product before writing.
            const productIds = Array.from(quantities.keys());

            const productRefs = productIds.map((productId) =>
              adminDb.collection("products").doc(productId)
            );

            const productSnapshots = await Promise.all(
              productRefs.map((ref) => transaction.get(ref))
            );

            for (
              let index = 0;
              index < productSnapshots.length;
              index++
            ) {
              const productSnapshot = productSnapshots[index];
              const productId = productIds[index];
              const productQuantities =
                quantities.get(productId)!;

              if (!productSnapshot.exists) {
                return {
                  ok: false as const,
                  status: 409,
                  message:
                    "A product is missing. Stock could not be restored.",
                };
              }

              const product = productSnapshot.data();

              if (
                Array.isArray(product?.sizes) &&
                product.sizes.length > 0
              ) {
                // Restore only the exact sizes ordered.
                const sizes = product.sizes as Array<{
                  name: string;
                  stock: number;
                }>;

                if (
                  sizes.length > 50 ||
                  sizes.some(
                    (size) =>
                      !size ||
                      typeof size.name !== "string" ||
                      !size.name.trim() ||
                      size.name.trim().length > 30 ||
                      !Number.isSafeInteger(size.stock) ||
                      size.stock < 0
                  )
                ) {
                  return {
                    ok: false as const,
                    status: 409,
                    message:
                      "Product size stock information is invalid.",
                  };
                }

                const normalizedNames = sizes.map((size) =>
                  size.name.trim().toLowerCase()
                );

                if (
                  new Set(normalizedNames).size !== sizes.length
                ) {
                  return {
                    ok: false as const,
                    status: 409,
                    message:
                      "Product contains duplicate size entries.",
                  };
                }

                const updatedSizes = sizes.map((size) => ({
                  name: size.name.trim(),
                  stock: size.stock,
                }));

                for (const [
                  selectedSize,
                  quantity,
                ] of productQuantities.entries()) {
                  if (selectedSize === null) {
                    return {
                      ok: false as const,
                      status: 409,
                      message:
                        "Order size is missing for a sized product. Stock could not be restored safely.",
                    };
                  }

                  const sizeIndex = updatedSizes.findIndex(
                    (size) => size.name === selectedSize
                  );

                  if (sizeIndex === -1) {
                    return {
                      ok: false as const,
                      status: 409,
                      message:
                        "An ordered size no longer exists. Stock could not be restored safely.",
                    };
                  }

                  const newSizeStock =
                    updatedSizes[sizeIndex].stock + quantity;

                  if (!Number.isSafeInteger(newSizeStock)) {
                    return {
                      ok: false as const,
                      status: 409,
                      message:
                        "Restored size stock exceeds the safe limit.",
                    };
                  }

                  updatedSizes[sizeIndex] = {
                    ...updatedSizes[sizeIndex],
                    stock: newSizeStock,
                  };
                }

                const totalStock = updatedSizes.reduce(
                  (total, size) => total + size.stock,
                  0
                );

                if (!Number.isSafeInteger(totalStock)) {
                  return {
                    ok: false as const,
                    status: 409,
                    message:
                      "Restored product stock exceeds the safe limit.",
                  };
                }

                stockUpdates.push({
                  ref: productRefs[index],
                  stock: totalStock,
                  sizes: updatedSizes,
                });
              } else {
                // Existing products without configured sizes.
                for (const selectedSize of productQuantities.keys()) {
                  if (selectedSize !== null) {
                    return {
                      ok: false as const,
                      status: 409,
                      message:
                        "Order contains a size for a product without configured sizes.",
                    };
                  }
                }

                const currentStock = product?.stock;
                const totalQuantity = Array.from(
                  productQuantities.values()
                ).reduce((total, quantity) => total + quantity, 0);

                if (
                  typeof currentStock !== "number" ||
                  !Number.isSafeInteger(currentStock) ||
                  currentStock < 0 ||
                  !Number.isSafeInteger(
                    currentStock + totalQuantity
                  )
                ) {
                  return {
                    ok: false as const,
                    status: 409,
                    message:
                      "Product stock information is invalid.",
                  };
                }

                stockUpdates.push({
                  ref: productRefs[index],
                  stock: currentStock + totalQuantity,
                });
              }
            }

            // All reads are complete. Restore stock atomically.
            for (const update of stockUpdates) {
              transaction.update(update.ref, {
                stock: update.stock,
                ...(update.sizes
                  ? { sizes: update.sizes }
                  : {}),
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
            message: shouldRestoreStock
              ? "Order cancelled and stock restored successfully."
              : "Order cancelled successfully. Stock restoration was not required.",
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

    // Update order status.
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
            return {
              ok: false as const,
              status: 404,
              message: "Order not found.",
            };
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
              message: `Order cannot transition from ${
                currentStatus || "Unknown"
              } to ${status}.`,
            };
          }

          // Prevent active orders from using products being deleted.
          if (
            ["Pending", "Processing", "Shipped"].includes(status)
          ) {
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
                  message:
                    "Order contains invalid product information.",
                };
              }

              productIds.add(item.id);
            }

            const productRefs = Array.from(productIds).map(
              (productId) =>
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
                message:
                  "An order product is being deleted or is unavailable.",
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

    // Update tracking information.
    if (action === "updateTracking") {
      const trackingNumber = cleanString(
        body.trackingNumber,
        100
      );
      const courier = cleanString(body.courier, 100);

      if (!trackingNumber || !courier) {
        return NextResponse.json(
          {
            success: false,
            message: "Tracking number and courier are required.",
          },
          { status: 400 }
        );
      }

      const result = await adminDb.runTransaction(
        async (transaction) => {
          const snapshot = await transaction.get(orderRef);

          if (!snapshot.exists) {
            return {
              ok: false as const,
              status: 404,
              message: "Order not found.",
            };
          }

          const currentStatus = snapshot.data()?.status;

          if (
            currentStatus === "Cancelled" ||
            currentStatus === "Delivered"
          ) {
            return {
              ok: false as const,
              status: 409,
              message:
                "Tracking cannot be updated for cancelled or delivered orders.",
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
      {
        success: false,
        message: "Unable to process order update.",
      },
      { status: 500 }
    );
  }
}
