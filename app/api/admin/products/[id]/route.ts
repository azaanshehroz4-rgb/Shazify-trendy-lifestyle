
import { NextResponse } from "next/server";
import {
  adminDb,
  adminAuth,
} from "../../../../lib/firebaseAdmin";
import {
  FieldValue,
} from "firebase-admin/firestore";
import {
  getSubcategories,
  isValidParentCategory,
  isValidSubcategory,
} from "../../../../lib/productCategories";
export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

type CleanSize = {
  name: string;
  stock: number;
};

function cleanString(value: unknown, maxLength: number) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function isValidHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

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

  return decoded;
}

function validateSizes(value: unknown): CleanSize[] | null {
  if (!Array.isArray(value) || value.length > 50) {
    return null;
  }

  const result: CleanSize[] = [];
  const names = new Set<string>();

  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      return null;
    }

    const name =
      typeof item.name === "string"
        ? item.name.trim()
        : "";

    const stock = item.stock;

    if (
      !name ||
      name.length > 30 ||
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      return null;
    }

    const normalized = name.toLowerCase();

    if (names.has(normalized)) {
      return null;
    }

    names.add(normalized);

    result.push({ name, stock });
  }

  return result;
}

function getValidProductId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(id)
  );
}

/* =====================================================
   PATCH: SECURE PRODUCT UPDATE + SIZE INVENTORY PROTECTION
===================================================== */

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await verifyAdmin(req);

    const { id } = await context.params;

    if (!getValidProductId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product ID." },
        { status: 400 }
      );
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await req.json();

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid request body." },
          { status: 400 }
        );
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request body." },
        { status: 400 }
      );
    }
    const name = cleanString(body.name, 200);
    const parentCategory = cleanString(body.parentCategory, 100);
    const subcategory = cleanString(body.subcategory, 100);
    const category = cleanString(body.category, 100);

    const isKnownParentCategory =
      isValidParentCategory(parentCategory);
    const description = cleanString(body.description, 10000);

    const pinterestTitle = cleanString(
      body.pinterestTitle,
      300
    );

    const pinterestDescription = cleanString(
      body.pinterestDescription,
      2000
    );

    const affiliateLink = cleanString(
      body.affiliateLink,
      2000
    );

    const sku = cleanString(body.sku, 100).toUpperCase();

    const image = cleanString(body.image, 2000);

   if (!name || !parentCategory || !category) {
  return NextResponse.json(
    {
      success: false,
      message: "Product name and category are required.",
    },
    { status: 400 }
  );
}

if (isKnownParentCategory) {
  const allowedSubcategories =
    getSubcategories(parentCategory);

  if (
    allowedSubcategories.length > 0 &&
    (
      !subcategory ||
      !isValidSubcategory(parentCategory, subcategory)
    )
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid product subcategory.",
      },
      { status: 400 }
    );
  }

  if (
    allowedSubcategories.length === 0 &&
    subcategory
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "This parent category does not allow subcategories.",
      },
      { status: 400 }
    );
  }

  if (category !== (subcategory || parentCategory)) {
    return NextResponse.json(
      {
        success: false,
        message: "Product category does not match its selection.",
      },
      { status: 400 }
    );
  }
} else if (subcategory || category !== parentCategory) {
  return NextResponse.json(
    {
      success: false,
      message: "Invalid legacy category information.",
    },
    { status: 400 }
  );
}

    const price = body.price;
    const oldPrice = body.oldPrice;
    const rating = body.rating;

    if (
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid product price." },
        { status: 400 }
      );
    }

    if (
      oldPrice !== null &&
      (
        typeof oldPrice !== "number" ||
        !Number.isFinite(oldPrice) ||
        oldPrice <= 0
      )
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid old price." },
        { status: 400 }
      );
    }

    if (
      typeof rating !== "number" ||
      !Number.isFinite(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid product rating." },
        { status: 400 }
      );
    }

    if (
      typeof body.isDeal !== "boolean" ||
      sku.length > 100
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid product information." },
        { status: 400 }
      );
    }

    if (
      !image ||
      !isValidHttpsUrl(image) ||
      (affiliateLink && !isValidHttpsUrl(affiliateLink))
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid product image or affiliate URL.",
        },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(body.images) ||
      body.images.length > 4 ||
      body.images.some(
        (item) =>
          typeof item !== "string" ||
          !isValidHttpsUrl(item.trim())
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Product images must be valid HTTPS URLs.",
        },
        { status: 400 }
      );
    }

    const images = body.images.map(
      (item) => (item as string).trim()
    );

    const sizes = validateSizes(body.sizes);

    if (!sizes) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid size inventory information.",
        },
        { status: 400 }
      );
    }

    let finalStock: number;

    if (sizes.length > 0) {
      finalStock = sizes.reduce(
        (total, size) => total + size.stock,
        0
      );

      if (!Number.isSafeInteger(finalStock)) {
        return NextResponse.json(
          {
            success: false,
            message: "Total size stock exceeds the safe limit.",
          },
          { status: 400 }
        );
      }
    } else {
      if (
        !Number.isSafeInteger(body.stock) ||
        (body.stock as number) < 0
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid stock quantity." },
          { status: 400 }
        );
      }

      finalStock = body.stock as number;
    }

    const productRef = adminDb
      .collection("products")
      .doc(id);

    const privateRef = adminDb
      .collection("privateProductData")
      .doc(id);

    const activeStatuses = [
      "Pending",
      "Processing",
      "Shipped",
    ];

    const activeOrdersQuery = adminDb
      .collection("orders")
      .where("status", "in", activeStatuses);

    const result = await adminDb.runTransaction(
      async (transaction) => {
        // All reads happen before writes.
        const [
          productSnapshot,
          activeOrdersSnapshot,
        ] = await Promise.all([
          transaction.get(productRef),
          transaction.get(activeOrdersQuery),
        ]);

        if (!productSnapshot.exists) {
          return {
            ok: false as const,
            status: 404,
            message: "Product not found.",
          };
        }

        const existingProduct = productSnapshot.data();
         if (
      !isKnownParentCategory &&
      existingProduct?.category !== category
     ) {
       return {
         ok: false as const,
         status: 400,
         message:
           "This legacy category cannot be changed to an unsupported category.",
         };
      }
        if (existingProduct?.deleting === true) {
          return {
            ok: false as const,
            status: 409,
            message: "This product is being deleted.",
          };
        }

        // Collect sizes currently reserved by active orders.
        const orderedSizes = new Set<string>();
        let hasActiveOrderWithoutSize = false;
        let hasActiveOrderWithSize = false;

        for (const orderSnapshot of activeOrdersSnapshot.docs) {
          const order = orderSnapshot.data();

          if (!Array.isArray(order.products)) {
            continue;
          }

          for (const item of order.products) {
            if (
              !item ||
              typeof item !== "object" ||
              item.id !== id
            ) {
              continue;
            }

            if (item.selectedSize === undefined) {
              hasActiveOrderWithoutSize = true;
              continue;
            }

            if (
              typeof item.selectedSize !== "string" ||
              !item.selectedSize.trim() ||
              item.selectedSize.trim().length > 30
            ) {
              return {
                ok: false as const,
                status: 409,
                message:
                  "An active order has invalid size information. Product inventory cannot be changed safely.",
              };
            }

            hasActiveOrderWithSize = true;
            orderedSizes.add(item.selectedSize.trim());
          }
        }

        // Prevent changing between size-based and normal inventory
        // while active orders still depend on the existing structure.
        if (
          (sizes.length > 0 && hasActiveOrderWithoutSize) ||
          (sizes.length === 0 && hasActiveOrderWithSize)
        ) {
          return {
            ok: false as const,
            status: 409,
            message:
              "Inventory type cannot be changed while active orders exist for this product.",
          };
        }

        // Every size used by an active order must remain available
        // under exactly the same name.
        for (const orderedSize of orderedSizes) {
          if (
            !sizes.some(
              (size) => size.name === orderedSize
            )
          ) {
            return {
              ok: false as const,
              status: 409,
              message:
                `Size "${orderedSize}" belongs to an active order and cannot be renamed or removed until that order is completed or cancelled.`,
            };
          }
        }

        // Preserve existing product update fields.
        transaction.update(productRef, {
          name,
          parentCategory,
          subcategory,
          category,
          image,
          images,
          price,
          oldPrice,
          rating,
          stock: finalStock,
          sizes,
          description,
          pinterestTitle,
          pinterestDescription,
          affiliateLink,
          isDeal: body.isDeal,
          updatedAt: FieldValue.serverTimestamp(),
          sku: FieldValue.delete(),
        });

        // Keep Markaz SKU private.
        transaction.set(
          privateRef,
          {
            shazifyProductId: id,
            markazSku: sku || null,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return {
          ok: true as const,
        };
      }
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          message: result.message,
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Product updated successfully.",
    });
  } catch (error) {
    console.error("Admin product update error:", error);

    const message =
      error instanceof Error ? error.message : "";

    const status =
      message === "Unauthorized"
        ? 401
        : message === "Forbidden"
          ? 403
          : 500;

    return NextResponse.json(
      {
        success: false,
        message:
          status === 401
            ? "Please login as admin."
            : status === 403
              ? "Admin access denied."
              : "Unable to update product.",
      },
      { status }
    );
  }
}

/* =====================================================
   DELETE: EXISTING PRODUCT DELETION FUNCTIONALITY
===================================================== */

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
      console.error(
        "Product deletion lock release failed:",
        error
      );
      return false;
    }
  };

  try {
    await verifyAdmin(req);

    const { id } = await context.params;

    if (!getValidProductId(id)) {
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
          throw new Error(
            "Unable to release product deletion lock."
          );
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
