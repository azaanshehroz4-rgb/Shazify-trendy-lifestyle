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
        { status: 401 },
      );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 },
      );
    }

    let decodedToken;

    try {
      decodedToken = await adminAuth.verifyIdToken(token, true);
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired authentication token." },
        { status: 401 },
      );
    }

    if (
  decodedToken.email !== ADMIN_EMAIL ||
  decodedToken.email_verified !== true
) {
      return NextResponse.json(
        { error: "Admin access only." },
        { status: 403 },
      );
    }

    // Fetch return requests securely
    const snapshot = await adminDb
      .collection("returnRequests")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();

    const safeDateToISOString = (value: unknown): string | null => {
      if (
        !value ||
        typeof value !== "object" ||
        !("toDate" in value) ||
        typeof value.toDate !== "function"
      ) {
        return null;
      }

      try {
        const date = value.toDate();

        if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
          return null;
        }

        return date.toISOString();
      } catch {
        return null;
      }
    };
    const requests = snapshot.docs.map((doc) => {
      const data = doc.data();

      return {
        id: doc.id,
        orderId: data.orderId,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        reason: data.reason,
        description: data.description || "",
        status: data.status,
        createdAt: safeDateToISOString(data.createdAt),
        deliveredAt: safeDateToISOString(data.deliveredAt),
        adminNote: data.adminNote || "",
        instructionsSent: data.instructionsSent === true,
        returnInstructions: data.returnInstructions || null,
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
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const authorization = req.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 },
      );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 },
      );
    }

    let decodedToken;

    try {
      decodedToken = await adminAuth.verifyIdToken(token, true);
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired authentication token." },
        { status: 401 },
      );
    }

    if (
  decodedToken.email !== ADMIN_EMAIL ||
  decodedToken.email_verified !== true
) {
      return NextResponse.json(
        { error: "Admin access only." },
        { status: 403 },
      );
    }

    let body;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      );
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const bodyData = body as Record<string, unknown>;

    if (
      typeof bodyData.requestId !== "string" ||
      typeof bodyData.action !== "string"
    ) {
      return NextResponse.json(
        { error: "Request ID and action must be valid text." },
        { status: 400 },
      );
    }

    const requestId = bodyData.requestId.trim();
    const action = bodyData.action.trim();

    if (
      !requestId ||
      requestId.length > 128 ||
      !/^[a-zA-Z0-9_-]+$/.test(requestId)
    ) {
      return NextResponse.json(
        { error: "Invalid request ID." },
        { status: 400 },
      );
    }

    const requestRef = adminDb.collection("returnRequests").doc(requestId);

    const requestSnapshot = await requestRef.get();

    if (!requestSnapshot.exists) {
      return NextResponse.json(
        { error: "Return request not found." },
        { status: 404 },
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

    const customerEmail = String(returnRequest.customerEmail || "").trim();
    const isValidCustomerEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      customerEmail,
    );

    const customerName = String(returnRequest.customerName || "Customer");

    const orderId = String(returnRequest.orderId || "")
      .replace(/[\r\n]/g, "")
      .trim();

    // SEND RETURN INSTRUCTIONS
    if (action === "SendInstructions") {
      if (returnRequest.status !== "Approved") {
        return NextResponse.json(
          { error: "Only approved requests can receive return instructions." },
          { status: 400 },
        );
      }
      // Prevent updating or resending instructions after expiry
      const existingDeadline = String(
        returnRequest.returnInstructions?.deadline || "",
      ).trim();

      const existingDeadlineMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        existingDeadline,
      );

      if (existingDeadline) {
        if (!existingDeadlineMatch) {
          return NextResponse.json(
            { error: "Existing return deadline is invalid." },
            { status: 409 },
          );
        }

        const [, existingYear, existingMonth, existingDay] =
          existingDeadlineMatch;

        const existingDate = new Date(
          Number(existingYear),
          Number(existingMonth) - 1,
          Number(existingDay),
        );

        if (
          existingDate.getFullYear() !== Number(existingYear) ||
          existingDate.getMonth() !== Number(existingMonth) - 1 ||
          existingDate.getDate() !== Number(existingDay)
        ) {
          return NextResponse.json(
            { error: "Existing return deadline is invalid." },
            { status: 409 },
          );
        }

        const existingDeadlineEnd = new Date(
          `${existingDeadline}T23:59:59+05:00`,
        ).getTime();

        if (Date.now() > existingDeadlineEnd) {
          return NextResponse.json(
            {
              error:
                "This return deadline has expired. Return instructions can no longer be updated or resent.",
            },
            { status: 409 },
          );
        }
      }

      const stringFields = [
        "returnType",
        "returnMethod",
        "courierName",
        "returnAddress",
        "instructions",
        "deadline",
        "trackingNumber",
      ];

      if (
        stringFields.some(
          (field) =>
            bodyData[field] !== undefined &&
            typeof bodyData[field] !== "string",
        )
      ) {
        return NextResponse.json(
          { error: "Return instruction fields must be valid text." },
          { status: 400 },
        );
      }

      const returnType = String(bodyData.returnType || "").trim();
      const returnMethod = String(bodyData.returnMethod || "").trim();
      const courierName = String(bodyData.courierName || "").trim();
      const returnAddress = String(bodyData.returnAddress || "").trim();
      const instructions = String(bodyData.instructions || "").trim();
      const deadline = String(bodyData.deadline || "").trim();

      if (!deadline) {
        return NextResponse.json(
          { error: "Return deadline is required." },
          { status: 400 },
        );
      }

      const deadlineMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);

      if (!deadlineMatch) {
        return NextResponse.json(
          { error: "Please enter a valid return deadline." },
          { status: 400 },
        );
      }

      const [, year, month, day] = deadlineMatch;

      const deadlineDate = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
      );

      if (
        deadlineDate.getFullYear() !== Number(year) ||
        deadlineDate.getMonth() !== Number(month) - 1 ||
        deadlineDate.getDate() !== Number(day)
      ) {
        return NextResponse.json(
          { error: "Please enter a valid return deadline." },
          { status: 400 },
        );
      }

      const newDeadlineEnd = new Date(`${deadline}T23:59:59+05:00`).getTime();

      if (!Number.isFinite(newDeadlineEnd) || newDeadlineEnd <= Date.now()) {
        return NextResponse.json(
          { error: "Return deadline must be a future date." },
          { status: 400 },
        );
      }
      const trackingNumber = String(bodyData.trackingNumber || "").trim();

      if (
        !["Direct Shazify", "Markaz"].includes(returnType) ||
        !["Courier", "Pickup"].includes(returnMethod) ||
        !instructions
      ) {
        return NextResponse.json(
          { error: "Please provide valid return instructions." },
          { status: 400 },
        );
      }

      if (returnMethod === "Courier" && !returnAddress) {
        return NextResponse.json(
          { error: "Return address is required for courier returns." },
          { status: 400 },
        );
      }

      if (
        [courierName, returnAddress, instructions, trackingNumber].some(
          (value) => value.length > 2000,
        )
      ) {
        return NextResponse.json(
          { error: "Return instruction details are too long." },
          { status: 400 },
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

      const transactionResult = await adminDb.runTransaction(
        async (transaction) => {
          const freshSnapshot = await transaction.get(requestRef);

          if (!freshSnapshot.exists) {
            return "NOT_FOUND";
          }

          const freshData = freshSnapshot.data();

          if (freshData?.status !== "Approved") {
            return "NOT_APPROVED";
          }

          const freshDeadline = String(
            freshData.returnInstructions?.deadline || "",
          ).trim();

          if (freshDeadline) {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(freshDeadline);

            if (!match) {
              return "INVALID_DEADLINE";
            }

            const [, y, m, d] = match;

            const date = new Date(Number(y), Number(m) - 1, Number(d));

            if (
              date.getFullYear() !== Number(y) ||
              date.getMonth() !== Number(m) - 1 ||
              date.getDate() !== Number(d)
            ) {
              return "INVALID_DEADLINE";
            }

            const deadlineEnd = new Date(
              `${freshDeadline}T23:59:59+05:00`,
            ).getTime();

            if (Date.now() > deadlineEnd) {
              return "EXPIRED";
            }
          }

          transaction.update(requestRef, {
            returnInstructions,
            instructionsSent: true,
          });

          return "SUCCESS";
        },
      );

      if (transactionResult === "NOT_FOUND") {
        return NextResponse.json(
          { error: "Return request not found." },
          { status: 404 },
        );
      }

      if (transactionResult === "NOT_APPROVED") {
        return NextResponse.json(
          { error: "Only approved requests can receive return instructions." },
          { status: 409 },
        );
      }

      if (transactionResult === "INVALID_DEADLINE") {
        return NextResponse.json(
          { error: "Existing return deadline is invalid." },
          { status: 409 },
        );
      }

      if (transactionResult === "EXPIRED") {
        return NextResponse.json(
          { error: "This return deadline has expired." },
          { status: 409 },
        );
      }

      let emailSent = false;

      if (isValidCustomerEmail) {
        try {
          const emailResult = await resend.emails.send({
            from: "Shazify <orders@shazify.shop>",
            to: customerEmail,
            replyTo: "shazifyofficial@gmail.com",
            subject: `Return Instructions - ${orderId}`,
            html: `
              <div style="font-family:Arial,sans-serif;line-height:1.7">
                <h2>Hello ${escapeHtml(customerName)},</h2>
                <p>Your return instructions for order
                <strong>${escapeHtml(orderId)}</strong> are ready.</p>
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
            console.error(
              "Return instructions email error:",
              emailResult.error,
            );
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
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }

    if (
      bodyData.adminNote !== undefined &&
      typeof bodyData.adminNote !== "string"
    ) {
      return NextResponse.json(
        { error: "Admin note must be valid text." },
        { status: 400 },
      );
    }

    const adminNote = String(bodyData.adminNote || "").trim();

    if (adminNote.length > 1000) {
      return NextResponse.json(
        { error: "Admin note is too long." },
        { status: 400 },
      );
    }

    if (returnRequest.status !== "Pending") {
      return NextResponse.json(
        { error: "This request has already been reviewed." },
        { status: 409 },
      );
    }

    const reviewResult = await adminDb.runTransaction(async (transaction) => {
      const freshSnapshot = await transaction.get(requestRef);

      if (!freshSnapshot.exists) {
        return "NOT_FOUND";
      }

      if (freshSnapshot.data()?.status !== "Pending") {
        return "ALREADY_REVIEWED";
      }

      transaction.update(requestRef, {
        status: action,
        adminNote,
        reviewedAt: new Date(),
        reviewedBy: decodedToken.email,
      });

      return "SUCCESS";
    });

    if (reviewResult === "NOT_FOUND") {
      return NextResponse.json(
        { error: "Return request not found." },
        { status: 404 },
      );
    }

    if (reviewResult === "ALREADY_REVIEWED") {
      return NextResponse.json(
        { error: "This request has already been reviewed." },
        { status: 409 },
      );
    }

    let emailSent = false;

    if (isValidCustomerEmail) {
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
              <h2>Hello ${escapeHtml(customerName)},</h2>
              <p>Your return request for order
              <strong>${escapeHtml(orderId)}</strong> has been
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
      { status: 500 },
    );
  }
}
