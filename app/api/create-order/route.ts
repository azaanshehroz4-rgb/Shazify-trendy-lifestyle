
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { createHash, randomBytes } from "node:crypto";
import { adminDb, adminAuth } from "../../lib/firebaseAdmin";

export const runtime = "nodejs";

type CheckoutMode = "account" | "guest";
type DisplayCurrency = "PKR" | "USD" | "EUR" | "GBP";

type CartInput = {
  id: string;
  quantity: number;
  selectedSize?: unknown;
};

type NormalizedCartItem = {
  id: string;
  quantity: number;
  selectedSize?: string;
};

type ApiResult =
  | {
      ok: true;
      orderId: string;
      orderDocId: string;
      alreadyCreated?: boolean;
    }
  | {
      ok: false;
      status: number;
      message: string;
    };

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanString(value: unknown, maxLength: number) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function isValidDisplayCurrency(
  value: unknown
): value is DisplayCurrency {
  return ["PKR", "USD", "EUR", "GBP"].includes(
    String(value)
  );
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 400 }
      );
    }

    const checkoutMode = body.checkoutMode as CheckoutMode;

    if (!["account", "guest"].includes(checkoutMode)) {
      return NextResponse.json(
        { success: false, message: "Invalid checkout mode." },
        { status: 400 }
      );
    }

    // Verify account customers using Firebase Auth.
    let userId: string | null = null;
    let authenticatedEmail: string | null = null;

    if (checkoutMode === "account") {
      const authorization = req.headers.get("authorization");
      const token = authorization?.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

      if (!token) {
        return NextResponse.json(
          { success: false, message: "Authentication required." },
          { status: 401 }
        );
      }

      try {
        const decodedToken = await adminAuth.verifyIdToken(
          token,
          true
        );

        userId = decodedToken.uid;
        authenticatedEmail =
          typeof decodedToken.email === "string"
            ? decodedToken.email.trim().toLowerCase()
            : null;
      } catch {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid or expired login session.",
          },
          { status: 401 }
        );
      }
    }

    const fullName = cleanString(body.fullName, 100);

    const email =
      checkoutMode === "account"
        ? authenticatedEmail || ""
        : cleanString(body.email, 254).toLowerCase();

    const phone = cleanString(body.phone, 30);
    const city = cleanString(body.city, 100);
    const postalCode = cleanString(body.postalCode, 20);
    const country = cleanString(body.country, 100);
    const address = cleanString(body.address, 500);

    if (
      !fullName ||
      !emailRegex.test(email) ||
      !phone ||
      !city ||
      !country ||
      !address
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide valid customer details.",
        },
        { status: 400 }
      );
    }

    if (phone.length < 7) {
      return NextResponse.json(
        { success: false, message: "Invalid phone number." },
        { status: 400 }
      );
    }

    // Until PayFast is approved, only COD is accepted.
    if (body.paymentMethod !== "Cash on Delivery") {
      return NextResponse.json(
        {
          success: false,
          message: "This payment method is not available.",
        },
        { status: 400 }
      );
    }

    const displayCurrency = isValidDisplayCurrency(
      body.displayCurrency
    )
      ? body.displayCurrency
      : "PKR";

    const idempotencyKey = cleanString(
      body.idempotencyKey,
      100
    );

    if (
      idempotencyKey.length < 16 ||
      !/^[a-zA-Z0-9_-]+$/.test(idempotencyKey)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid order request key.",
        },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(body.cart) ||
      body.cart.length === 0 ||
      body.cart.length > 30
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your cart is empty or invalid.",
        },
        { status: 400 }
      );
    }

    // Normalize and aggregate cart lines by product ID + selected size.
    // Prices, names, images and stock are always fetched from Firestore.
    const cartItems = new Map<string, NormalizedCartItem>();

    for (const rawItem of body.cart as CartInput[]) {
      if (
        !rawItem ||
        typeof rawItem.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,150}$/.test(rawItem.id) ||
        !Number.isSafeInteger(rawItem.quantity) ||
        rawItem.quantity < 1 ||
        rawItem.quantity > 99
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid cart item." },
          { status: 400 }
        );
      }

      let selectedSize: string | undefined;

      if (rawItem.selectedSize !== undefined) {
        if (
          typeof rawItem.selectedSize !== "string" ||
          !rawItem.selectedSize.trim() ||
          rawItem.selectedSize.trim().length > 30
        ) {
          return NextResponse.json(
            {
              success: false,
              message: "Invalid product size selection.",
            },
            { status: 400 }
          );
        }

        selectedSize = rawItem.selectedSize.trim();
      }

      const key = JSON.stringify([
        rawItem.id,
        selectedSize ?? null,
      ]);

      const existing = cartItems.get(key);
      const nextQuantity =
        (existing?.quantity || 0) + rawItem.quantity;

      if (nextQuantity > 99) {
        return NextResponse.json(
          {
            success: false,
            message: "Maximum product quantity exceeded.",
          },
          { status: 400 }
        );
      }

      cartItems.set(key, {
        id: rawItem.id,
        quantity: nextQuantity,
        ...(selectedSize !== undefined
          ? { selectedSize }
          : {}),
      });
    }

    if (cartItems.size > 30) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many different cart items.",
        },
        { status: 400 }
      );
    }

    // Group cart lines by product so each Firestore product
    // document is read and updated only once.
    const productGroups = new Map<
      string,
      NormalizedCartItem[]
    >();

    for (const item of cartItems.values()) {
      const group = productGroups.get(item.id) || [];
      group.push(item);
      productGroups.set(item.id, group);
    }

    const scope =
      checkoutMode === "account"
        ? `account:${userId}`
        : `guest:${email}`;

    const idempotencyId = createHash("sha256")
      .update(`${scope}:${idempotencyKey}`)
      .digest("hex");

    const idempotencyRef = adminDb
      .collection("orderIdempotency")
      .doc(idempotencyId);

    const orderRef = adminDb.collection("orders").doc();

    const orderId =
      `SHZ-${Date.now()}-${randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

    const productEntries = Array.from(
      productGroups.entries()
    );

    const result: ApiResult = await adminDb.runTransaction(
      async (transaction): Promise<ApiResult> => {
        // Read the idempotency record first.
        const previousRequest = await transaction.get(
          idempotencyRef
        );

        if (previousRequest.exists) {
          const previous = previousRequest.data();

          if (previous?.scope !== scope) {
            return {
              ok: false,
              status: 409,
              message: "Order request conflict.",
            };
          }

          return {
            ok: true,
            orderId: previous.orderId,
            orderDocId: previous.orderDocId,
            alreadyCreated: true,
          };
        }

        // Read every product before performing any writes.
        const productRefs = productEntries.map(
          ([productId]) =>
            adminDb.collection("products").doc(productId)
        );

        const productSnapshots = await Promise.all(
          productRefs.map((ref) => transaction.get(ref))
        );

        const orderProducts: Array<{
          id: string;
          name: string;
          category: string;
          image: string;
          price: number;
          oldPrice: number;
          rating: number;
          quantity: number;
          affiliateLink: string;
          selectedSize?: string;
        }> = [];

        let totalItems = 0;
        let totalPrice = 0;

        const stockUpdates: Array<{
          ref: FirebaseFirestore.DocumentReference;
          stock: number;
          sizes?: Array<{
            name: string;
            stock: number;
          }>;
        }> = [];

        for (
          let index = 0;
          index < productSnapshots.length;
          index++
        ) {
          const snapshot = productSnapshots[index];
          const [productId, requestedItems] =
            productEntries[index];

          if (!snapshot.exists) {
            return {
              ok: false,
              status: 404,
              message:
                "A product in your cart is no longer available.",
            };
          }

          const product = snapshot.data();

          if (!product) {
            return {
              ok: false,
              status: 404,
              message: "Product information is unavailable.",
            };
          }

          if (product.deleting === true) {
            return {
              ok: false,
              status: 409,
              message:
                "This product is temporarily unavailable. Please try again later.",
            };
          }

          const affiliateLink =
            typeof product.affiliateLink === "string"
              ? product.affiliateLink.trim()
              : "";

          if (affiliateLink) {
            return {
              ok: false,
              status: 400,
              message:
                "Affiliate products cannot be ordered through checkout.",
            };
          }

          const price = product.price;

          if (
            typeof price !== "number" ||
            !Number.isFinite(price) ||
            price <= 0 ||
            product.currency !== "PKR"
          ) {
            return {
              ok: false,
              status: 400,
              message:
                "A product has invalid price information.",
            };
          }

          const name = cleanString(product.name, 200);
          const category = cleanString(product.category, 100);
          const image = cleanString(product.image, 2000);

          if (!name || !category || !image) {
            return {
              ok: false,
              status: 400,
              message: "A product has incomplete information.",
            };
          }

          const oldPrice =
            typeof product.oldPrice === "number" &&
            Number.isFinite(product.oldPrice)
              ? product.oldPrice
              : price;

          const rating =
            typeof product.rating === "number" &&
            Number.isFinite(product.rating)
              ? product.rating
              : 0;

          const hasSizes =
            product.sizes !== undefined &&
            product.sizes !== null;

          if (
            hasSizes &&
            !Array.isArray(product.sizes)
          ) {
            return {
              ok: false,
              status: 400,
              message:
                "A product has invalid size information.",
            };
          }

          const configuredSizes: Array<{
            name: string;
            stock: number;
          }> = hasSizes
            ? product.sizes
            : [];

          if (configuredSizes.length > 50) {
            return {
              ok: false,
              status: 400,
              message:
                "A product has invalid size information.",
            };
          }

          const normalizedSizes: Array<{
            name: string;
            stock: number;
          }> = [];

          const sizeNames = new Set<string>();

          for (const size of configuredSizes) {
            if (
              !size ||
              typeof size !== "object" ||
              typeof size.name !== "string" ||
              !size.name.trim() ||
              size.name.trim().length > 30 ||
              !Number.isSafeInteger(size.stock) ||
              size.stock < 0
            ) {
              return {
                ok: false,
                status: 400,
                message:
                  "A product has invalid size information.",
              };
            }

            const sizeName = size.name.trim();
            const normalizedName = sizeName.toLowerCase();

            if (sizeNames.has(normalizedName)) {
              return {
                ok: false,
                status: 400,
                message:
                  "A product has duplicate size information.",
              };
            }

            sizeNames.add(normalizedName);

            normalizedSizes.push({
              name: sizeName,
              stock: size.stock,
            });
          }

          const productHasSizes =
            normalizedSizes.length > 0;

          const requestedSizeNames = new Set<string>();

          let updatedSizes = normalizedSizes.map(
            (size) => ({ ...size })
          );

          let newStock: number;

          if (productHasSizes) {
            // Sized product: every cart line must select a configured size.
            for (const requestedItem of requestedItems) {
              if (requestedItem.selectedSize === undefined) {
                return {
                  ok: false,
                  status: 400,
                  message:
                    `Please select a size for ${name}.`,
                };
              }

              const selectedSizeIndex =
                updatedSizes.findIndex(
                  (size) =>
                    size.name === requestedItem.selectedSize
                );

              if (selectedSizeIndex === -1) {
                return {
                  ok: false,
                  status: 400,
                  message:
                    `The selected size for ${name} is invalid.`,
                };
              }

              if (
                requestedSizeNames.has(
                  requestedItem.selectedSize
                )
              ) {
                return {
                  ok: false,
                  status: 400,
                  message:
                    "Duplicate size cart lines are not valid.",
                };
              }

              requestedSizeNames.add(
                requestedItem.selectedSize
              );

              const selectedSize =
                updatedSizes[selectedSizeIndex];

              if (
                selectedSize.stock <
                requestedItem.quantity
              ) {
                return {
                  ok: false,
                  status: 409,
                  message:
                    `Insufficient stock for ${name}, size ${selectedSize.name}.`,
                };
              }

              updatedSizes[selectedSizeIndex] = {
                ...selectedSize,
                stock:
                  selectedSize.stock -
                  requestedItem.quantity,
              };

              orderProducts.push({
                id: productId,
                name,
                category,
                image,
                price,
                oldPrice,
                rating,
                quantity: requestedItem.quantity,
                affiliateLink: "",
                selectedSize: selectedSize.name,
              });

              totalItems += requestedItem.quantity;
              totalPrice +=
                price * requestedItem.quantity;
            }

            newStock = updatedSizes.reduce(
              (total, size) => total + size.stock,
              0
            );

            if (!Number.isSafeInteger(newStock)) {
              return {
                ok: false,
                status: 400,
                message:
                  "A product has invalid stock information.",
              };
            }

            stockUpdates.push({
              ref: productRefs[index],
              stock: newStock,
              sizes: updatedSizes,
            });
          } else {
            // No-size product: retain the existing overall stock flow.
            const stock = product.stock;

            if (
              typeof stock !== "number" ||
              !Number.isSafeInteger(stock) ||
              stock < 0
            ) {
              return {
                ok: false,
                status: 400,
                message:
                  "A product has invalid stock information.",
              };
            }

            if (
              requestedItems.some(
                (item) => item.selectedSize !== undefined
              )
            ) {
              return {
                ok: false,
                status: 400,
                message:
                  `This product does not have selectable sizes: ${name}.`,
              };
            }

            const requestedQuantity =
              requestedItems.reduce(
                (total, item) => total + item.quantity,
                0
              );

            if (requestedQuantity > 99) {
              return {
                ok: false,
                status: 400,
                message:
                  "Maximum product quantity exceeded.",
              };
            }

            if (stock < requestedQuantity) {
              return {
                ok: false,
                status: 409,
                message:
                  `Insufficient stock for ${name}.`,
              };
            }

            newStock = stock - requestedQuantity;

            for (const requestedItem of requestedItems) {
              orderProducts.push({
                id: productId,
                name,
                category,
                image,
                price,
                oldPrice,
                rating,
                quantity: requestedItem.quantity,
                affiliateLink: "",
              });

              totalItems += requestedItem.quantity;
              totalPrice +=
                price * requestedItem.quantity;
            }

            stockUpdates.push({
              ref: productRefs[index],
              stock: newStock,
            });
          }
        }

        if (
          !Number.isSafeInteger(totalItems) ||
          !Number.isFinite(totalPrice) ||
          totalPrice <= 0
        ) {
          return {
            ok: false,
            status: 400,
            message: "Invalid order total.",
          };
        }

        // All reads are complete. Now write order, stock and idempotency.
        transaction.create(orderRef, {
          orderId,
          fullName,
          email,
          phone,
          city,
          postalCode,
          country,
          address,
          paymentMethod: "Cash on Delivery",
          products: orderProducts,
          totalItems,
          totalPrice,
          currency: "PKR",
          displayCurrency,
          status: "Pending",
          paymentStatus: "Pending",
          stockDeducted: true,
          trackingNumber: "",
          checkoutType: checkoutMode,
          isGuestOrder: checkoutMode === "guest",
          ...(userId ? { userId } : {}),
          createdAt: FieldValue.serverTimestamp(),
        });

        for (const update of stockUpdates) {
          transaction.update(update.ref, {
            stock: update.stock,
            ...(update.sizes
              ? { sizes: update.sizes }
              : {}),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        transaction.create(idempotencyRef, {
          scope,
          orderId,
          orderDocId: orderRef.id,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          ok: true,
          orderId,
          orderDocId: orderRef.id,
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

    return NextResponse.json(
      {
        success: true,
        orderId: result.orderId,
        orderDocId: result.orderDocId,
        alreadyCreated: result.alreadyCreated || false,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("CREATE ORDER API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to place your order. Please try again.",
      },
      { status: 500 }
    );
  }
}
