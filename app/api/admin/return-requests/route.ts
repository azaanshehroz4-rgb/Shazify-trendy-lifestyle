
import { NextResponse } from "next/server";
import { adminDb, adminAuth } from "../../../lib/firebaseAdmin";
import { resend } from "../../../lib/resend";

export const runtime = "nodejs";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

export async function GET(req: Request) {
  try {
    // Verify admin login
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
        { error: "Admin access only." },
        { status: 403 }
      );
    }

    // Fetch return requests securely
    const snapshot = await adminDb
      .collection("returnRequests")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const requests = snapshot.docs.map((doc) => {
      const data = doc.data();

      return {
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate?.().toISOString() || null,
        deliveredAt: data.deliveredAt?.toDate?.().toISOString() || null,
      };
    });

    return NextResponse.json({
      success: true,
      requests,
    });
  } catch (error) {
    console.error("ADMIN RETURN REQUESTS ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load return requests." },
      { status: 500 }
    );
  }
  
}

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
        { error: "Admin access only." },
        { status: 403 }
      );
    }

    const body = await req.json();

    const requestId = String(body.requestId || "").trim();
    const action = String(body.action || "").trim();

    if (!requestId) {
      return NextResponse.json(
        { error: "Request ID is required." },
        { status: 400 }
      );
    }

    const requestRef = adminDb
      .collection("returnRequests")
      .doc(requestId);

    const requestSnapshot = await requestRef.get();

    if (!requestSnapshot.exists) {
      return NextResponse.json(
        { error: "Return request not found." },
        { status: 404 }
      );
    }

    const returnRequest = requestSnapshot.data()!;

    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (char) => {
        const entities: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        };
        return entities[char];
      });

    const customerEmail = String(
      returnRequest.customerEmail || ""
    ).trim();

    const customerName = escapeHtml(
      String(returnRequest.customerName || "Customer")
    );

    const orderId = escapeHtml(
      String(returnRequest.orderId || "")
    );

    // SEND RETURN INSTRUCTIONS
    if (action === "SendInstructions") {
      if (returnRequest.status !== "Approved") {
        return NextResponse.json(
          { error: "Only approved requests can receive return instructions." },
          { status: 400 }
        );
      }
      // Prevent updating or resending instructions after expiry
const existingDeadline = String(
  returnRequest.returnInstructions?.deadline || ""
).trim();

if (/^\d{4}-\d{2}-\d{2}$/.test(existingDeadline)) {
  const existingDeadlineEnd = new Date(
    `${existingDeadline}T23:59:59+05:00`
  ).getTime();

  if (Date.now() > existingDeadlineEnd) {
    return NextResponse.json(
      {
        error:
          "This return deadline has expired. Return instructions can no longer be updated or resent.",
      },
      { status: 409 }
    );
  }
}

      const returnType = String(body.returnType || "").trim();
      const returnMethod = String(body.returnMethod || "").trim();
      const courierName = String(body.courierName || "").trim();
      const returnAddress = String(body.returnAddress || "").trim();
      const instructions = String(body.instructions || "").trim();
      const deadline = String(body.deadline || "").trim();
      if (!deadline) {
  return NextResponse.json(
    { error: "Return deadline is required." },
    { status: 400 }
  );
}

if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
  return NextResponse.json(
    { error: "Please enter a valid return deadline." },
    { status: 400 }
  );
}

const newDeadlineEnd = new Date(
  `${deadline}T23:59:59+05:00`
).getTime();

if (
  !Number.isFinite(newDeadlineEnd) ||
  newDeadlineEnd <= Date.now()
) {
  return NextResponse.json(
    { error: "Return deadline must be a future date." },
    { status: 400 }
  );
}
      const trackingNumber = String(body.trackingNumber || "").trim();

      if (
        !["Direct Shazify", "Markaz"].includes(returnType) ||
        !["Courier", "Pickup"].includes(returnMethod) ||
        !instructions
      ) {
        return NextResponse.json(
          { error: "Please provide valid return instructions." },
          { status: 400 }
        );
      }

      if (returnMethod === "Courier" && !returnAddress) {
        return NextResponse.json(
          { error: "Return address is required for courier returns." },
          { status: 400 }
        );
      }

      if (
        [courierName, returnAddress, instructions, trackingNumber].some(
          (value) => value.length > 2000
        )
      ) {
        return NextResponse.json(
          { error: "Return instruction details are too long." },
          { status: 400 }
        );
      }

      const returnInstructions = {
        returnType,
        returnMethod,
        courierName,
        returnAddress,
        instructions,
        deadline,
        trackingNumber,
        sentAt: new Date(),
        sentBy: decodedToken.email,
      };

      await requestRef.update({
        returnInstructions,
        instructionsSent: true,
      });

      let emailSent = false;

      if (customerEmail) {
        try {
          const emailResult = await resend.emails.send({
            from: "Shazify <orders@shazify.shop>",
            to: customerEmail,
            replyTo: "shazifyofficial@gmail.com",
            subject: `Return Instructions - ${orderId}`,
            html: `
              <div style="font-family:Arial,sans-serif;line-height:1.7">
                <h2>Hello ${customerName},</h2>
                <p>Your return instructions for order
                <strong>${orderId}</strong> are ready.</p>

                <p><strong>Return type:</strong> ${escapeHtml(returnType)}</p>
                <p><strong>Return method:</strong> ${escapeHtml(returnMethod)}</p>

                ${
                  courierName
                    ? `<p><strong>Courier:</strong> ${escapeHtml(courierName)}</p>`
                    : ""
                }

                ${
                  returnAddress
                    ? `<p><strong>Return address:</strong><br/>${escapeHtml(returnAddress).replace(/\n/g, "<br/>")}</p>`
                    : ""
                }

                <p><strong>Instructions:</strong><br/>
                ${escapeHtml(instructions).replace(/\n/g, "<br/>")}</p>

                ${
                  deadline
                    ? `<p><strong>Return deadline:</strong> ${escapeHtml(deadline)}</p>`
                    : ""
                }

                ${
                  trackingNumber
                    ? `<p><strong>Tracking number:</strong> ${escapeHtml(trackingNumber)}</p>`
                    : ""
                }

                <p>Please follow these instructions before dispatching your parcel.</p>
                <p>Thank you for choosing Shazify.</p>
                <p>Shazify Customer Support</p>
              </div>
            `,
          });

          if (!emailResult.error) {
            emailSent = true;
          } else {
            console.error("Return instructions email error:", emailResult.error);
          }
        } catch (emailError) {
          console.error("Return instructions email failed:", emailError);
        }
      }

      return NextResponse.json({
        success: true,
        message: "Return instructions saved.",
        emailSent,
      });
    }

    // APPROVE OR REJECT
    if (!["Approved", "Rejected"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action." },
        { status: 400 }
      );
    }

    const adminNote = String(body.adminNote || "").trim();

    if (adminNote.length > 1000) {
      return NextResponse.json(
        { error: "Admin note is too long." },
        { status: 400 }
      );
    }

    if (returnRequest.status !== "Pending") {
      return NextResponse.json(
        { error: "This request has already been reviewed." },
        { status: 409 }
      );
    }

    await requestRef.update({
      status: action,
      adminNote,
      reviewedAt: new Date(),
      reviewedBy: decodedToken.email,
    });

    let emailSent = false;

    if (customerEmail) {
      try {
        const isApproved = action === "Approved";
        const safeNote = escapeHtml(adminNote);

        const emailResult = await resend.emails.send({
          from: "Shazify <orders@shazify.shop>",
          to: customerEmail,
          replyTo: "shazifyofficial@gmail.com",
          subject: isApproved
            ? `Return Request Approved - ${orderId}`
            : `Return Request Update - ${orderId}`,
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.7">
              <h2>Hello ${customerName},</h2>
              <p>Your return request for order
              <strong>${orderId}</strong> has been
              <strong>${action}</strong>.</p>
              ${
                isApproved
                  ? "<p>Our team will send you separate return instructions. Please do not dispatch the parcel until you receive them.</p>"
                  : "<p>Unfortunately, we are unable to approve your return request.</p>"
              }
              ${
                safeNote
                  ? `<p><strong>Additional note:</strong> ${safeNote}</p>`
                  : ""
              }
              <p>Thank you for contacting Shazify.</p>
              <p>Shazify Customer Support</p>
            </div>
          `,
        });

        if (!emailResult.error) {
          emailSent = true;
        } else {
          console.error("Return email error:", emailResult.error);
        }
      } catch (emailError) {
        console.error("Return email sending failed:", emailError);
      }
    }

    return NextResponse.json({
      success: true,
      message: `${action} successfully.`,
      emailSent,
    });
  } catch (error) {
    console.error("RETURN REVIEW ERROR:", error);

    return NextResponse.json(
      { error: "Unable to process return request." },
      { status: 500 }
    );
  }
}
