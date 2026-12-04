
"use client";

import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../lib/firebase";
import Image from "next/image";
import { useAuth } from "../../../context/AuthContext";
import { formatPrice } from "../../../lib/currency";

export default function OrderDetailsPage() {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const orderId =
    typeof id === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(id)
      ? id
      : null;

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.push(
        `/login?redirect=/account/orders/${encodeURIComponent(
          orderId || ""
        )}`
      );
      return;
    }

    if (!orderId) {
      setOrder(null);
      setLoading(false);
      return;
    }

    const fetchOrder = async () => {
      setLoading(true);

      try {
        const docRef = doc(db, "orders", orderId);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          setOrder(null);
          return;
        }

        const orderData = docSnap.data();

        // Security: make sure this order belongs to
        // the currently logged-in user.
        if (orderData.userId !== user.uid) {
          setOrder(null);
          return;
        }

        setOrder({
          id: docSnap.id,
          ...orderData,
        });
      } catch (error) {
        console.error("Order fetch error:", error);
        setOrder(null);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [orderId, user, authLoading, router]);

  return (
    <>
      <Navbar />

      <div className="max-w-6xl mx-auto p-10">
        <h1 className="text-4xl font-bold text-pink-600 mb-8">
          Order Details
        </h1>

        {loading || authLoading ? (
          <p>Loading...</p>
        ) : !order ? (
          <p>Order not found.</p>
        ) : (
          <div className="bg-white rounded-2xl shadow-lg p-8">
            <h2 className="text-2xl font-bold">
              Order {order.orderId || order.id.slice(0, 8)}
            </h2>

            <p className="mt-4">
              Email: {order.email}
            </p>

            <p>
              Total Items: {order.totalItems}
            </p>

            <p className="text-pink-600 font-bold">
              Total Price:{" "}
              {formatPrice(
                order.totalPrice,
                order.currency || "PKR"
              )}
            </p>

            <div className="mt-8 border rounded-xl p-6 bg-gray-50">
              <h3 className="text-xl font-bold mb-5">
                Customer Information
              </h3>

              <div className="space-y-2">
                <p>
                  <span className="font-semibold">Name:</span>{" "}
                  {order.fullName}
                </p>

                <p>
                  <span className="font-semibold">Phone:</span>{" "}
                  {order.phone}
                </p>

                <p>
                  <span className="font-semibold">Address:</span>{" "}
                  {order.address}
                </p>

                <p>
                  <span className="font-semibold">City:</span>{" "}
                  {order.city}
                </p>

                <p>
                  <span className="font-semibold">Country:</span>{" "}
                  {order.country}
                </p>

                <p>
                  <span className="font-semibold">Postal Code:</span>{" "}
                  {order.postalCode}
                </p>
              </div>
            </div>

            <p className="mt-6">
              Status:
              <span
                className={`ml-2 px-3 py-1 rounded-full ${
                  order.status === "Pending"
                    ? "bg-yellow-100 text-yellow-700"
                    : order.status === "Processing"
                    ? "bg-blue-100 text-blue-700"
                    : order.status === "Shipped"
                    ? "bg-purple-100 text-purple-700"
                    : order.status === "Cancelled"
                    ? "bg-red-100 text-red-700"
                    : "bg-green-100 text-green-700"
                }`}
              >
                {order.status}
              </span>
            </p>

            <div className="mt-8 border-t pt-6">
              <h3 className="text-xl font-bold mb-5">
                Products
              </h3>

              <div className="space-y-2">
                {(Array.isArray(order.products)
                  ? order.products
                  : []
                ).map((product: any, index: number) => (
                  <div
                    key={`${product.id}-${product.selectedSize ?? "default"}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-4 border-b py-4"
                  >
                    <div className="flex items-center gap-4">
                      <Image
                        src={product.image}
                        alt={product.name}
                        width={80}
                        height={80}
                        className="rounded-lg object-cover"
                      />

                      <div>
                        <h4 className="font-bold">
                          {product.name}
                        </h4>

                        {typeof product.selectedSize === "string" &&
                          product.selectedSize.trim() && (
                            <p className="text-pink-600 font-medium mt-1">
                              Size: {product.selectedSize}
                            </p>
                          )}

                        <p className="text-gray-500">
                          Quantity: {product.quantity}
                        </p>
                      </div>
                    </div>

                    <p className="font-bold text-pink-600">
                      {formatPrice(
                        product.price * product.quantity,
                        order.currency || "PKR"
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 border-t pt-6">
              <h3 className="text-xl font-bold mb-6">
                Order Tracking
              </h3>

              <div className="flex justify-between items-center">
                <div className="text-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                      [
                        "Pending",
                        "Processing",
                        "Shipped",
                        "Delivered",
                      ].includes(order.status)
                        ? "bg-pink-600 text-white"
                        : "bg-gray-200"
                    }`}
                  >
                    📦
                  </div>
                  <p className="mt-2">Pending</p>
                </div>

                <div className="flex-1 h-1 bg-gray-300 mx-2" />

                <div className="text-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                      [
                        "Processing",
                        "Shipped",
                        "Delivered",
                      ].includes(order.status)
                        ? "bg-pink-600 text-white"
                        : "bg-gray-200"
                    }`}
                  >
                    ⚙️
                  </div>
                  <p className="mt-2">Processing</p>
                </div>

                <div className="flex-1 h-1 bg-gray-300 mx-2" />

                <div className="text-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                      ["Shipped", "Delivered"].includes(order.status)
                        ? "bg-pink-600 text-white"
                        : "bg-gray-200"
                    }`}
                  >
                    🚚
                  </div>
                  <p className="mt-2">Shipped</p>
                </div>

                <div className="flex-1 h-1 bg-gray-300 mx-2" />

                <div className="text-center">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                      order.status === "Delivered"
                        ? "bg-green-600 text-white"
                        : "bg-gray-200"
                    }`}
                  >
                    ✅
                  </div>
                  <p className="mt-2">Delivered</p>
                </div>
              </div>
            </div>

            <div className="mt-10 border-t pt-8">
              <h2 className="text-2xl font-bold mb-6">
                Tracking Information
              </h2>

              <div className="space-y-4">
                <p>
                  <strong>Courier:</strong>{" "}
                  {order.courier || "Not Assigned Yet"}
                </p>

                <p>
                  <strong>Tracking Number:</strong>{" "}
                  {order.trackingNumber || "Not Available"}
                </p>

                {order.trackingNumber && (
                  <a
                    href={
                      order.courier === "Leopards"
                        ? "https://www.leopardscourier.com/tracking"
                        : order.courier === "TCS"
                        ? "https://www.tcsexpress.com/tracking"
                        : order.courier === "M&P"
                        ? "https://mulphilog.com/track-shipment"
                        : order.courier === "Pakistan Post"
                        ? "https://ep.gov.pk/track"
                        : order.courier === "DHL"
                        ? "https://www.dhl.com/global-en/home/tracking.html"
                        : order.courier === "PostEx"
                        ? "https://postex.pk/tracking"
                        : "#"
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block bg-pink-600 text-white px-6 py-3 rounded-xl hover:bg-pink-700 transition"
                  >
                    Track Shipment
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <Footer />
    </>
  );
}
