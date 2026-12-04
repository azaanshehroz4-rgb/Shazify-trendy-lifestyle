
"use client";

import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../lib/firebase";
import { useAuth } from "../../../context/AuthContext";
import { logActivity } from "../../../lib/activityLogger";
import { formatPrice } from "../../../lib/currency";

export default function AdminOrderDetailsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { id } = useParams();

  const orderId =
    typeof id === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(id)
      ? id
      : null;

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const ADMIN_EMAIL = "shazifyofficial@gmail.com";

  const isVerifiedAdmin =
    !!user &&
    user.email === ADMIN_EMAIL &&
    user.emailVerified;

  const [trackingNumber, setTrackingNumber] = useState("");
  const [courier, setCourier] = useState("");

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.push("/login");
      return;
    }

    if (
      user.email !== ADMIN_EMAIL ||
      !user.emailVerified
    ) {
      router.push("/");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (authLoading) return;

    if (
      !user ||
      user.email !== ADMIN_EMAIL ||
      !user.emailVerified
    ) {
      setLoading(false);
      return;
    }

    if (!orderId) {
      setLoading(false);
      return;
    }

    const fetchOrder = async () => {
      try {
        const docRef = doc(db, "orders", orderId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setOrder({
            id: docSnap.id,
            ...docSnap.data(),
          });

          setTrackingNumber(
            docSnap.data().trackingNumber || ""
          );

          setCourier(docSnap.data().courier || "");
        }
      } catch (error) {
        console.error("FETCH ADMIN ORDER ERROR:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [orderId, user, authLoading]);

  const recordActivity = async (message: string) => {
    try {
      await logActivity(message);
    } catch (error) {
      console.error("Activity logging failed:", error);
    }
  };

  const updateStatus = async (status: string) => {
    if (!order || !isVerifiedAdmin || !user) {
      alert("Verified admin access required.");
      return;
    }

    try {
      const token = await user.getIdToken();

      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "updateStatus",
            status,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to update order status."
        );
      }

      const orderRef = doc(db, "orders", order.id);
      const updatedSnap = await getDoc(orderRef);

      if (updatedSnap.exists()) {
        setOrder({
          id: updatedSnap.id,
          ...updatedSnap.data(),
        });
      }

      await recordActivity(
        `Order ${order.id.slice(0, 8)} status changed to ${status}`
      );

      alert("Order status updated successfully!");
    } catch (error) {
      console.error("Update order status error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Failed to update order status."
      );
    }
  };

  const saveTrackingInfo = async () => {
    if (!order || !user || !isVerifiedAdmin) {
      alert("Verified admin access required.");
      return;
    }

    if (!trackingNumber.trim() || !courier.trim()) {
      alert("Please enter both tracking number and courier.");
      return;
    }

    try {
      const token = await user.getIdToken();

      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "updateTracking",
            trackingNumber: trackingNumber.trim(),
            courier: courier.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to save tracking information."
        );
      }

      const orderRef = doc(db, "orders", order.id);
      const updatedSnap = await getDoc(orderRef);

      if (updatedSnap.exists()) {
        setOrder({
          id: updatedSnap.id,
          ...updatedSnap.data(),
        });
      }

      await recordActivity(
        `Tracking updated for ${order.orderId || order.id}`
      );

      alert("Tracking information saved!");
    } catch (error) {
      console.error("Save tracking error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Failed to save tracking information."
      );
    }
  };

  const cancelOrder = async () => {
    if (!order || !user || !isVerifiedAdmin) {
      alert("Verified admin access required.");
      return;
    }

    if (
      order.status !== "Pending" &&
      order.status !== "Processing"
    ) {
      alert(
        "Only Pending or Processing orders can be cancelled."
      );
      return;
    }

    const confirmCancel = window.confirm(
      "Are you sure you want to cancel this order? This action cannot be undone."
    );

    if (!confirmCancel) return;

    const cancellationReason = window.prompt(
      "Enter the cancellation reason:"
    );

    if (cancellationReason === null) return;

    try {
      const token = await user.getIdToken();

      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "cancel",
            cancellationReason: cancellationReason.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to cancel this order."
        );
      }

      const orderRef = doc(db, "orders", order.id);
      const updatedSnap = await getDoc(orderRef);

      if (updatedSnap.exists()) {
        setOrder({
          id: updatedSnap.id,
          ...updatedSnap.data(),
        });
      }

      await recordActivity(
        `Order ${order.id.slice(0, 8)} cancelled by admin`
      );

      alert(result.message || "Order cancelled successfully!");
    } catch (error) {
      console.error("Cancel order error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Failed to cancel order."
      );
    }
  };

  return (
    <>
      <Navbar />

      <div className="max-w-7xl mx-auto p-10">
        <h1 className="text-4xl font-bold text-pink-600 mb-8">
          Order Details
        </h1>

        <div className="bg-white rounded-2xl shadow-lg p-8">
          {authLoading ||
          !user ||
          user.email !== ADMIN_EMAIL ||
          !user.emailVerified ||
          loading ? (
            <p className="text-gray-500">
              Loading Order...
            </p>
          ) : order ? (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold">
                  Order #{order.id.slice(0, 8)}
                </h2>

                <div className="mt-4 space-y-2">
                  <p>
                    <strong>Name:</strong> {order.fullName}
                  </p>

                  <p>
                    <strong>Email:</strong> {order.email}
                  </p>

                  <p>
                    <strong>Phone:</strong> {order.phone}
                  </p>

                  <p>
                    <strong>City:</strong> {order.city}
                  </p>

                  <p>
                    <strong>Postal Code:</strong> {order.postalCode}
                  </p>

                  <p>
                    <strong>Country:</strong> {order.country}
                  </p>

                  <p>
                    <strong>Address:</strong> {order.address}
                  </p>

                  <p>
                    <strong>Payment:</strong> {order.paymentMethod}
                  </p>
                </div>

                <p className="text-pink-600 font-bold mt-2">
                  Total:{" "}
                  {formatPrice(
                    order.totalPrice,
                    order.currency || "PKR"
                  )}
                </p>

                <p className="text-gray-600">
                  Total Items: {order.totalItems}
                </p>

                <p className="mt-2">
                  Status:
                  <span className="ml-2 bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full">
                    {order.status}
                  </span>
                </p>

                <div className="flex flex-wrap gap-3 mt-6">
                  <button
                    onClick={() => updateStatus("Processing")}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg"
                  >
                    Processing
                  </button>

                  <button
                    onClick={() => updateStatus("Shipped")}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg"
                  >
                    Shipped
                  </button>

                  <button
                    onClick={() => updateStatus("Delivered")}
                    className="bg-purple-600 text-white px-4 py-2 rounded-lg"
                  >
                    Delivered
                  </button>

                  {(order.status === "Pending" ||
                    order.status === "Processing") && (
                    <button
                      onClick={cancelOrder}
                      className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>

                <div className="mt-10">
                  <h2 className="text-2xl font-bold mb-6">
                    Ordered Products
                  </h2>

                  <div className="space-y-4">
                    {(Array.isArray(order.products)
                      ? order.products
                      : []
                    ).map((item: any, index: number) => (
                      <div
                        key={`${item.id}-${item.selectedSize ?? "default"}-${index}`}
                        className="flex flex-wrap items-center justify-between gap-4 border rounded-xl p-4"
                      >
                        <div className="flex items-center gap-4">
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-20 h-20 rounded-lg object-cover border"
                          />

                          <div>
                            <h3 className="font-bold">
                              {item.name}
                            </h3>

                            {typeof item.selectedSize === "string" &&
                              item.selectedSize.trim() && (
                                <p className="text-pink-600 font-medium mt-1">
                                  Size: {item.selectedSize}
                                </p>
                              )}

                            <p className="text-gray-500">
                              Quantity: {item.quantity}
                            </p>
                          </div>
                        </div>

                        <p className="font-bold text-pink-600">
                          {formatPrice(
                            item.price,
                            order.currency || "PKR"
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-10 border-t pt-8">
                  <h2 className="text-2xl font-bold mb-6">
                    Tracking Information
                  </h2>

                  <div className="space-y-5">
                    <input
                      type="text"
                      placeholder="Tracking Number"
                      value={trackingNumber}
                      onChange={(e) =>
                        setTrackingNumber(e.target.value)
                      }
                      className="w-full border rounded-xl p-3"
                    />

                    <select
                      value={courier}
                      onChange={(e) =>
                        setCourier(e.target.value)
                      }
                      className="w-full border rounded-xl p-3"
                    >
                      <option value="">Select Courier</option>
                      <option value="Leopards">Leopards</option>
                      <option value="TCS">TCS</option>
                      <option value="M&P">M&P</option>
                      <option value="Pakistan Post">
                        Pakistan Post
                      </option>
                      <option value="DHL">DHL</option>
                      <option value="PostEx">PostEx</option>
                    </select>

                    <button
                      onClick={saveTrackingInfo}
                      className="bg-pink-600 text-white px-6 py-3 rounded-xl hover:bg-pink-700"
                    >
                      Save Tracking
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p>Order not found.</p>
          )}
        </div>
      </div>

      <Footer />
    </>
  );
}
