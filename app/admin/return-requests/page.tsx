
"use client";

import { useEffect, useState } from "react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AdminSidebar from "../../components/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";


type ReturnInstructions = {
  returnType: "Direct Shazify" | "Markaz";
  returnMethod: "Courier" | "Pickup";
  courierName?: string;
  returnAddress?: string;
  instructions: string;
  deadline?: string;
  trackingNumber?: string;
  sentAt?: string | null;
};

type ReturnRequest = {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  reason: string;
  description?: string;
  status: string;
  createdAt?: string | null;
  deliveredAt?: string | null;
  adminNote?: string;
  instructionsSent?: boolean;
  returnInstructions?: ReturnInstructions;
};

export default function AdminReturnRequestsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const ADMIN_EMAIL = "shazifyofficial@gmail.com";

  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [instructionForms, setInstructionForms] = useState<
  Record<string, {
    returnType: "Direct Shazify" | "Markaz";
    returnMethod: "Courier" | "Pickup";
    courierName: string;
    returnAddress: string;
    instructions: string;
    deadline: string;
    trackingNumber: string;
  }>
>({});

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.push("/login?redirect=/admin/return-requests");
      return;
    }

    if (user.email !== ADMIN_EMAIL) {
      router.push("/");
    }
  }, [user, loading, router]);

  const fetchRequests = async () => {
    if (!user || user.email !== ADMIN_EMAIL) return;

    try {
      setPageLoading(true);

      const token = await user.getIdToken();

      const response = await fetch("/api/admin/return-requests", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load requests.");
      }

      setRequests(data.requests || []);
    } catch (error) {
      console.error("Fetch return requests error:", error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to load return requests."
      );
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && user?.email === ADMIN_EMAIL) {
      fetchRequests();
    }
  }, [loading, user]);

  const reviewRequest = async (
    requestId: string,
    action: "Approved" | "Rejected"
  ) => {
    const confirmation = window.confirm(
      `Are you sure you want to ${action.toLowerCase()} this return request?`
    );

    if (!confirmation) return;

    try {
      setProcessingId(requestId);
      setMessage("");

      const token = await user!.getIdToken();

      const response = await fetch("/api/admin/return-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requestId,
          action,
          adminNote: notes[requestId] || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update request.");
      }

      setMessage(
        `${data.message} ${
          data.emailSent
            ? "Customer email sent successfully."
            : "Customer email could not be sent."
        }`
      );

      await fetchRequests();
    } catch (error) {
      console.error("Review request error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setProcessingId("");
    }
  };
  const sendReturnInstructions = async (requestId: string) => {
  const form = instructionForms[requestId];

  if (!form) {
    setMessage("Please fill in the return instructions.");
    return;
  }

  if (!form.instructions.trim()) {
    setMessage("Return instructions are required.");
    return;
  }

  if (form.returnMethod === "Courier" && !form.returnAddress.trim()) {
    setMessage("Return address is required for courier returns.");
    return;
  }

  if (
    form.returnType === "Markaz" &&
    !window.confirm(
      "Have you confirmed these return instructions with Markaz?"
    )
  ) {
    return;
  }

  try {
    setProcessingId(requestId);
    setMessage("");

    const token = await user!.getIdToken();

    const response = await fetch("/api/admin/return-requests", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        requestId,
        action: "SendInstructions",
        ...form,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to send return instructions.");
    }

    setMessage(
      data.emailSent
        ? "Return instructions saved and customer email sent successfully."
        : "Return instructions saved, but customer email could not be sent."
    );

    await fetchRequests();
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setProcessingId("");
  }
};
const updateInstructionForm = (
  requestId: string,
  field:
    | "returnType"
    | "returnMethod"
    | "courierName"
    | "returnAddress"
    | "instructions"
    | "deadline"
    | "trackingNumber",
  value: string
) => {
  setInstructionForms((prev) => {
    const current = prev[requestId] || {
      returnType: "Direct Shazify" as const,
      returnMethod: "Courier" as const,
      courierName: "",
      returnAddress: "",
      instructions: "",
      deadline: "",
      trackingNumber: "",
    };

    return {
      ...prev,
      [requestId]: {
        ...current,
        [field]: value,
      } as (typeof instructionForms)[string],
    };
  });
};

  if (loading || !user || user.email !== ADMIN_EMAIL) {
    return <p className="p-10">Checking admin access...</p>;
  }

  const pendingCount = requests.filter(
    (request) => request.status === "Pending"
  ).length;

  return (
    <div className="min-h-screen bg-gray-100">
      <Navbar />

      <div className="max-w-7xl mx-auto p-5 md:p-10">
        <div className="flex flex-col md:flex-row gap-8">
          <AdminSidebar />

          <main className="flex-1 min-w-0">
            <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-pink-600">
                  Return Requests
                </h1>

                <p className="text-gray-600 mt-2">
                  Review and manage customer return requests.
                </p>
              </div>

              <button
                onClick={fetchRequests}
                disabled={pageLoading}
                className="bg-pink-600 hover:bg-pink-700 disabled:opacity-60 text-white px-5 py-3 rounded-lg font-semibold"
              >
                {pageLoading ? "Loading..." : "Refresh"}
              </button>
            </div>

            <div className="bg-white rounded-xl shadow p-5 mb-6">
              <p className="text-gray-500">Pending Requests</p>
              <p className="text-3xl font-bold text-pink-600 mt-1">
                {pendingCount}
              </p>
            </div>

            {message && (
              <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-lg p-4 mb-6">
                {message}
              </div>
            )}

            {pageLoading ? (
              <p className="text-gray-600 p-6">
                Loading return requests...
              </p>
            ) : requests.length === 0 ? (
              <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
                No return requests found.
              </div>
            ) : (
              <div className="space-y-6">
                {requests.map((request) => (
                  <div
                    key={request.id}
                    className="bg-white rounded-xl shadow border p-5 md:p-6"
                  >
                    <div className="flex flex-wrap justify-between gap-3 mb-5">
                      <div>
                        <h2 className="text-xl font-bold text-gray-800">
                          Order: {request.orderId}
                        </h2>

                        <p className="text-sm text-gray-500 mt-1">
                          Submitted:{" "}
                          {request.createdAt
                            ? new Date(request.createdAt).toLocaleString()
                            : "Unavailable"}
                        </p>
                      </div>

                      <span
                        className={`px-4 py-2 rounded-full text-sm font-semibold ${
                          request.status === "Pending"
                            ? "bg-yellow-100 text-yellow-800"
                            : request.status === "Approved"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {request.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-gray-500">Customer Name</p>
                        <p className="font-semibold text-gray-800">
                          {request.customerName}
                        </p>
                      </div>

                      <div>
                        <p className="text-gray-500">Customer Email</p>
                        <p className="font-semibold text-gray-800 break-all">
                          {request.customerEmail}
                        </p>
                      </div>

                      <div>
                        <p className="text-gray-500">Return Reason</p>
                        <p className="font-semibold text-gray-800">
                          {request.reason}
                        </p>
                      </div>

                      <div>
                        <p className="text-gray-500">Delivery Date</p>
                        <p className="font-semibold text-gray-800">
                          {request.deliveredAt
                            ? new Date(request.deliveredAt).toLocaleString()
                            : "Unavailable"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <p className="text-gray-500 text-sm mb-1">
                        Customer Details
                      </p>

                      <p className="text-gray-800 whitespace-pre-wrap">
                        {request.description || "No additional details provided."}
                      </p>
                    </div>

                    {request.status === "Pending" && (
                      <div className="mt-6 border-t pt-5">
                        <label className="block font-semibold mb-2 text-gray-700">
                          Admin Note (Optional)
                        </label>

                        <textarea
                          value={notes[request.id] || ""}
                          onChange={(e) =>
                            setNotes((prev) => ({
                              ...prev,
                              [request.id]: e.target.value,
                            }))
                          }
                          maxLength={1000}
                          rows={3}
                          placeholder="Write instructions or reason for rejection..."
                          className="w-full border rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-pink-400"
                        />

                        <div className="flex flex-wrap gap-3 mt-4">
                          <button
                            onClick={() =>
                              reviewRequest(request.id, "Approved")
                            }
                            disabled={processingId === request.id}
                            className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-5 py-3 rounded-lg font-semibold"
                          >
                            {processingId === request.id
                              ? "Processing..."
                              : "Approve Request"}
                          </button>

                          <button
                            onClick={() =>
                              reviewRequest(request.id, "Rejected")
                            }
                            disabled={processingId === request.id}
                            className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-5 py-3 rounded-lg font-semibold"
                          >
                            {processingId === request.id
                              ? "Processing..."
                              : "Reject Request"}
                          </button>
                        </div>
                      </div>
                    )}

                    {request.adminNote && (
                      <div className="mt-5 bg-gray-50 rounded-lg p-4">
                        <p className="font-semibold text-gray-700">
                          Admin Note
                        </p>
                        <p className="text-gray-600 mt-1">
                          {request.adminNote}
                        </p>
                      </div>
                    )}
                    {request.status === "Approved" && (
  <div className="mt-6 border-t pt-5">
    <h3 className="text-lg font-bold text-pink-600 mb-4">
      Return Instructions
    </h3>

    {request.instructionsSent && (
      <p className="text-green-700 bg-green-50 rounded-lg p-3 mb-4">
        Instructions have already been sent. You can update and resend them.
      </p>
    )}

    {(() => {
      const form = instructionForms[request.id] || {
        returnType: "Direct Shazify" as const,
        returnMethod: "Courier" as const,
        courierName: "",
        returnAddress: "",
        instructions: "",
        deadline: "",
        trackingNumber: "",
      };

      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">
                Return Type
              </label>
              <select
                value={form.returnType}
                onChange={(e) =>
                  updateInstructionForm(
                    request.id,
                    "returnType",
                    e.target.value
                  )
                }
                className="w-full border rounded-lg px-4 py-3"
              >
                <option value="Direct Shazify">Direct Shazify</option>
                <option value="Markaz">Markaz</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">
                Return Method
              </label>
              <select
                value={form.returnMethod}
                onChange={(e) =>
                  updateInstructionForm(
                    request.id,
                    "returnMethod",
                    e.target.value
                  )
                }
                className="w-full border rounded-lg px-4 py-3"
              >
                <option value="Courier">Courier</option>
                <option value="Pickup">Pickup</option>
              </select>
            </div>
          </div>

          {form.returnMethod === "Courier" && (
            <>
              <div>
                <label className="block text-sm font-semibold mb-2">
                  Courier Name
                </label>
                <input
                  value={form.courierName}
                  onChange={(e) =>
                    updateInstructionForm(
                      request.id,
                      "courierName",
                      e.target.value
                    )
                  }
                  placeholder="e.g. TCS, Leopards"
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">
                  Return Address
                </label>
                <textarea
                  value={form.returnAddress}
                  onChange={(e) =>
                    updateInstructionForm(
                      request.id,
                      "returnAddress",
                      e.target.value
                    )
                  }
                  rows={3}
                  placeholder="Enter confirmed return address"
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-semibold mb-2">
              Instructions *
            </label>
            <textarea
              value={form.instructions}
              onChange={(e) =>
                updateInstructionForm(
                  request.id,
                  "instructions",
                  e.target.value
                )
              }
              rows={4}
              maxLength={3000}
              placeholder="Explain how the customer should return the product..."
              className="w-full border rounded-lg px-4 py-3"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">
                Return Deadline (Optional)
              </label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) =>
                  updateInstructionForm(
                    request.id,
                    "deadline",
                    e.target.value
                  )
                }
                className="w-full border rounded-lg px-4 py-3"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">
                Tracking Number (Optional)
              </label>
              <input
                value={form.trackingNumber}
                onChange={(e) =>
                  updateInstructionForm(
                    request.id,
                    "trackingNumber",
                    e.target.value
                  )
                }
                placeholder="Enter tracking number"
                className="w-full border rounded-lg px-4 py-3"
              />
            </div>
          </div>

          <button
            onClick={() => sendReturnInstructions(request.id)}
            disabled={processingId === request.id}
            className="bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-semibold"
          >
            {processingId === request.id
              ? "Sending..."
              : request.instructionsSent
              ? "Update & Resend Instructions"
              : "Send Return Instructions"}
          </button>
        </div>
      );
    })()}
  </div>
)}
                  </div>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      <Footer />
    </div>
  );
}
