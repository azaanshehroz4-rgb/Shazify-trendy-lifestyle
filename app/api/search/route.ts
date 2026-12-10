
import { NextResponse } from "next/server";
import { adminDb } from "../../lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await adminDb.collection("products").get();

    const products = snapshot.docs.map((document) => {
      const data = document.data();

      return {
        id: document.id,

        name:
          typeof data.name === "string"
            ? data.name
            : "",

        category:
          typeof data.category === "string"
            ? data.category
            : "",

        parentCategory:
          typeof data.parentCategory === "string"
            ? data.parentCategory
            : "",

        subcategory:
          typeof data.subcategory === "string"
            ? data.subcategory
            : "",
      };
    }).filter((product) => product.name.trim().length > 0);

    return NextResponse.json(
      { products },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Public search API error:", error);

    return NextResponse.json(
      { error: "Unable to load search products." },
      { status: 500 }
    );
  }
}
