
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
          { success: false, message: "Invalid or expired login session." },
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
        { success: false, message: "Please provide valid customer details." },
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
        { success: false, message: "This payment method is not available." },
        { status: 400 }
      );
    }

    const displayCurrency = isValidDisplayCurrency(body.displayCurrency)
      ? body.displayCurrency
      : "PKR";

    const idempotencyKey = cleanString(body.idempotencyKey, 100);

    if (
      idempotencyKey.length < 16 ||
      !/^[a-zA-Z0-9_-]+$/.test(idempotencyKey)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid order request key." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.cart) || body.cart.length === 0 || body.cart.length > 30) {
      return NextResponse.json(
        { success: false, message: "Your cart is empty or invalid." },
        { status: 400 }
      );
    }

    // Only product IDs and quantities are accepted from the browser.
    // Prices, names, images and stock are always fetched from Firestore.
    const quantities = new Map<string, number>();

    for (const item of body.cart as CartInput[]) {
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,150}$/.test(item.id) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid cart item." },
          { status: 400 }
        );
      }

      const nextQuantity =
        (quantities.get(item.id) || 0) + item.quantity;

      if (nextQuantity > 99) {
        return NextResponse.json(
          { success: false, message: "Maximum product quantity exceeded." },
          { status: 400 }
        );
      }

      quantities.set(item.id, nextQuantity);
    }

    if (quantities.size > 30) {
      return NextResponse.json(
        { success: false, message: "Too many different products." },
        { status: 400 }
      );
    }

    const scope = checkoutMode === "account"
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
      `SHZ-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`;

    const productEntries = Array.from(quantities.entries());

    const result: ApiResult = await adminDb.runTransaction(
      async (transaction): Promise<ApiResult> => {
        // Read the idempotency record first.
        const previousRequest = await transaction.get(idempotencyRef);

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
        const productRefs = productEntries.map(([productId]) =>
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
        }> = [];

        let totalItems = 0;
        let totalPrice = 0;

        const stockUpdates: Array<{
          ref: FirebaseFirestore.DocumentReference;
          newStock: number;
        }> = [];

        for (let index = 0; index < productSnapshots.length; index++) {
          const snapshot = productSnapshots[index];
          const [productId, quantity] = productEntries[index];

          if (!snapshot.exists) {
            return {
              ok: false,
              status: 404,
              message: "A product in your cart is no longer available.",
            };
          }

          if (snapshot.data()?.deleting === true) {
  return {
    ok: false,
    status: 409,
    message:
      "This product is temporarily unavailable. Please try again later.",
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

          const affiliateLink =
            typeof product.affiliateLink === "string"
              ? product.affiliateLink.trim()
              : "";

          if (affiliateLink) {
            return {
              ok: false,
              status: 400,
              message: "Affiliate products cannot be ordered through checkout.",
            };
          }

          const price = product.price;
          const stock = product.stock;

          if (
            typeof price !== "number" ||
            !Number.isFinite(price) ||
            price <= 0 ||
            product.currency !== "PKR"
          ) {
            return {
              ok: false,
              status: 400,
              message: "A product has invalid price information.",
            };
          }

          if (
            typeof stock !== "number" ||
            !Number.isSafeInteger(stock) ||
            stock < 0
          ) {
            return {
              ok: false,
              status: 400,
              message: "A product has invalid stock information.",
            };
          }

          if (stock < quantity) {
            return {
              ok: false,
              status: 409,
              message: `Insufficient stock for ${cleanString(product.name, 100) || "a product"}.`,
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

          orderProducts.push({
            id: productId,
            name,
            category,
            image,
            price,
            oldPrice,
            rating,
            quantity,
            affiliateLink: "",
          });

          totalItems += quantity;
          totalPrice += price * quantity;

          stockUpdates.push({
            ref: productRefs[index],
            newStock: stock - quantity,
          });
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

        // All reads are complete. Now write order, stock and idempotency record.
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
            stock: update.newStock,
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
        { success: false, message: result.message },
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
        message: "Unable to place your order. Please try again.",
      },
      { status: 500 }
    );
  }
}
