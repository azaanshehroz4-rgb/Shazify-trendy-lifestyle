
"use client";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { useEffect, useState } from "react";
import {
  collection,
  getDocs,
  getDoc,
  query,
  orderBy,
  doc,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import Link from "next/link";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";
import AdminSidebar from "../../components/AdminSidebar";
import { logActivity } from "../../lib/activityLogger";
import { formatPrice } from "../../lib/currency";

export default function AdminOrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const ADMIN_EMAIL = "shazifyofficial@gmail.com";

  const isVerifiedAdmin =
    !!user &&
    user.email === ADMIN_EMAIL &&
    user.emailVerified;

  const [orders, setOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.push("/login?redirect=/admin/orders");
      return;
    }

    if (!isVerifiedAdmin) {
      router.push("/");
    }
  }, [user, authLoading, router, isVerifiedAdmin]);

  useEffect(() => {
    if (authLoading) return;

    if (!isVerifiedAdmin) {
      setOrdersLoading(false);
      return;
    }

    const fetchOrders = async () => {
      try {
        const q = query(
          collection(db, "orders"),
          orderBy("createdAt", "desc")
        );

        const querySnapshot = await getDocs(q);

        const ordersData = querySnapshot.docs.map((orderDoc) => ({
          id: orderDoc.id,
          ...orderDoc.data(),
        }));

        setOrders(ordersData);
      } catch (error) {
        console.error("FETCH ADMIN ORDERS ERROR:", error);
      } finally {
        setOrdersLoading(false);
      }
    };

    fetchOrders();
  }, [user, authLoading, isVerifiedAdmin]);

  const recordActivity = async (message: string) => {
    try {
      await logActivity(message);
    } catch (error) {
      console.error("Activity logging failed:", error);
    }
  };

  const refreshOrder = async (
    orderId: string,
    fallbackUpdates: Record<string, any>
  ) => {
    try {
      const orderRef = doc(db, "orders", orderId);
      const updatedSnapshot = await getDoc(orderRef);

      if (updatedSnapshot.exists()) {
        setOrders((prev) =>
          prev.map((order) =>
            order.id === orderId
              ? {
                  id: updatedSnapshot.id,
                  ...updatedSnapshot.data(),
                }
              : order
          )
        );

        return;
      }
    } catch (error) {
      console.error("ORDER REFRESH ERROR:", error);
    }

    // API action successful hai; refresh fail ho to local status update karein.
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              ...fallbackUpdates,
            }
          : order
      )
    );
  };

  const isValidOrderId = (orderId: string) =>
    typeof orderId === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(orderId);

  const updateOrderStatus = async (
    orderId: string,
    status: string
  ) => {
    if (!isVerifiedAdmin) {
      alert("Verified admin access required.");
      return;
    }

    if (!isValidOrderId(orderId)) {
      alert("Invalid order ID.");
      return;
    }

    try {
      const token = await user.getIdToken();

      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}`,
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

      await refreshOrder(orderId, { status });

      await recordActivity(
        `Order ${orderId.slice(0, 8)} status changed to ${status}`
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

  const cancelOrder = async (orderId: string) => {
    if (!isVerifiedAdmin) {
      alert("Verified admin access required.");
      return;
    }

    if (!isValidOrderId(orderId)) {
      alert("Invalid order ID.");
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
        `/api/admin/orders/${encodeURIComponent(orderId)}`,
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

      await refreshOrder(orderId, {
        status: "Cancelled",
        cancellationReason: cancellationReason.trim(),
      });

      await recordActivity(
        `Order ${orderId.slice(0, 8)} cancelled by admin`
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
        <div className="flex gap-8">
          <AdminSidebar />

          <div className="flex-1">
            <h1 className="text-4xl font-bold text-pink-600 mb-8">
              Manage Orders
            </h1>

            <div className="bg-white rounded-2xl shadow-lg p-8">
              {authLoading ||
              !user ||
              !isVerifiedAdmin ||
              ordersLoading ? (
                <p className="text-gray-500">
                  Loading Orders...
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead className="bg-pink-600 text-white">
                      <tr>
                        <th className="p-4 text-left">Order ID</th>
                        <th className="p-4 text-left">Customer</th>
                        <th className="p-4 text-left">Items</th>
                        <th className="p-4 text-left">Products</th>
                        <th className="p-4 text-left">Total</th>
                        <th className="p-4 text-left">Status</th>
                        <th className="p-4 text-left">Action</th>
                      </tr>
                    </thead>

                    <tbody>
                      {orders.map((order: any) => {
                        const products = Array.isArray(order.products)
                          ? order.products
                          : [];

                        return (
                          <tr
                            key={order.id}
                            className="border-b hover:bg-gray-50"
                          >
                            <td className="p-4 font-semibold">
                              {order.orderId ||
                                order.id.slice(0, 8)}
                            </td>

                            <td className="p-4">
                              {order.email || "N/A"}
                            </td>

                            <td className="p-4">
                              {products.length} items
                            </td>

                            <td className="p-4">
                              <div className="flex -space-x-2">
                                {products
                                  .slice(0, 3)
                                  .map((product: any, index: number) => (
                                    <img
                                      key={
                                        product.id ||
                                        `${order.id}-${index}`
                                      }
                                      src={product.image || ""}
                                      alt={product.name || "Product"}
                                      className="w-12 h-12 rounded-lg object-cover border-2 border-white"
                                    />
                                  ))}
                              </div>
                            </td>

                            <td className="p-4 font-semibold">
                              {formatPrice(
                                order.totalPrice,
                                order.currency || "PKR"
                              )}
                            </td>

                            <td className="p-4">
                             <select
                              value={order.status || "Pending"}
                              disabled={order.status === "Cancelled"}
                                onChange={(e) =>
                                  updateOrderStatus(
                                  order.id,
                                 e.target.value
                                )
                               }
                               className="border rounded-lg px-3 py-2 disabled:opacity-70 disabled:cursor-not-allowed"
                             >
                                <option value="Pending">Pending</option>
                                <option value="Processing">Processing</option>
                                <option value="Shipped">Shipped</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>

                              {(order.status === "Pending" ||
                                order.status === "Processing") && (
                                <button
                                  onClick={() =>
                                    cancelOrder(order.id)
                                  }
                                  className="mt-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                                >
                                  Cancel Order
                                </button>
                              )}
                            </td>

                            <td className="p-4">
                              <div className="flex gap-2">
                                <Link
                                  href={`/admin/orders/${encodeURIComponent(
                                    order.id
                                  )}`}
                                  className="bg-pink-600 text-white px-4 py-2 rounded-lg hover:bg-pink-700"
                                >
                                  View
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </>
  );
}