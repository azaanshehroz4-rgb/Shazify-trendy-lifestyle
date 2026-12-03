
import { NextResponse } from "next/server";
import createImageKit from "@imagekit/nodejs";
import { adminAuth } from "../../../../lib/firebaseAdmin";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

const imagekit = new createImageKit({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY!,
});

export async function GET(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const decodedToken = await adminAuth.verifyIdToken(
      authorization.slice(7),
      true
    );

  if (
  decodedToken.email !== ADMIN_EMAIL ||
  decodedToken.email_verified !== true
) {
  return NextResponse.json(
    { error: "Unauthorized admin access." },
    { status: 403 }
  );
}

    const authenticationParameters =
      imagekit.helper.getAuthenticationParameters();

    return NextResponse.json(authenticationParameters);
  } catch (error) {
    console.error("BLOG IMAGEKIT AUTH ERROR:", error);

    return NextResponse.json(
      { error: "Unable to authorize blog image upload." },
      { status: 401 }
    );
  }
}
