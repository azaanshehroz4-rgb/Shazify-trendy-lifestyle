"use client";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { useEffect, useState } from "react";

import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";
import AdminSidebar from "../../components/AdminSidebar";

export default function AdminReviewsPage() {
     const { user, loading } = useAuth();
const router = useRouter();
  const [reviews, setReviews] = useState<any[]>([]);
  
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
const [migrationPreview, setMigrationPreview] = useState<any | null>(null);
const [previewError, setPreviewError] = useState("");
const [migrationExecuting, setMigrationExecuting] = useState(false);
const [migrationResult, setMigrationResult] = useState<any | null>(null);
  const ADMIN_EMAIL = "shazifyofficial@gmail.com";
useEffect(() => {
  if (loading) return;

  if (!user) {
    router.push("/login?redirect=/admin/reviews");
    return;
  }

  if (user.email !== ADMIN_EMAIL) {
    router.push("/");
  }
}, [user, loading, router]);


 
 
const fetchReviews = async () => {
  try {
    if (!user) return;

    const token = await user.getIdToken();

    const response = await fetch("/api/admin/reviews", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Failed to fetch reviews."
      );
    }

    setReviews(result.reviews || []);
  } catch (error) {
    console.error("Fetch reviews error:", error);
  } finally {
    setReviewsLoading(false);
  }
};

const previewReviewMigration = async () => {
  if (!user) return;

  setPreviewLoading(true);
  setPreviewError("");
  setMigrationPreview(null);

  try {
    const token = await user.getIdToken();

    const response = await fetch("/api/admin/reviews/migrate", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Failed to preview review migration."
      );
    }

    setMigrationPreview(result);
  } catch (error) {
    console.error("Review migration preview error:", error);

    setPreviewError(
      error instanceof Error
        ? error.message
        : "Unable to preview review migration."
    );
  } finally {
    setPreviewLoading(false);
  }
};


const executeReviewMigration = async () => {
  if (!user || migrationExecuting) return;

  if (!migrationPreview) {
    alert("Please run Preview Migration first.");
    return;
  }

  setMigrationExecuting(true);
  setMigrationResult(null);
  setPreviewError("");

  try {
    const token = await user.getIdToken();

    // Run a fresh read-only preview before migration.
    const previewResponse = await fetch(
      "/api/admin/reviews/migrate",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      }
    );

    const freshPreview = await previewResponse.json();

    if (!previewResponse.ok) {
      throw new Error(
        freshPreview.error || "Fresh preview failed."
      );
    }

    setMigrationPreview(freshPreview);

    if (!freshPreview.safeToMigrate) {
      throw new Error(
        "Identity conflicts detected. Migration stopped."
      );
    }

    if (
      freshPreview.totalReviews !== migrationPreview.totalReviews ||
      freshPreview.eligibleCount !== migrationPreview.eligibleCount
    ) {
      throw new Error(
        "Review counts changed since the previous preview. Please review the updated preview."
      );
    }

    if (freshPreview.eligibleCount === 0) {
      throw new Error("No eligible reviews found.");
    }

    const confirmed = window.confirm(
      `Final confirmation:\n\n` +
      `Total reviews: ${freshPreview.totalReviews}\n` +
      `Eligible reviews: ${freshPreview.eligibleCount}\n` +
      `Identity conflicts: ${freshPreview.conflictCount}\n\n` +
      `This will move private identity fields into privateReviewData and remove them from public reviews.\n\n` +
      `Do you want to execute the migration?`
    );

    if (!confirmed) return;

    const response = await fetch(
      "/api/admin/reviews/migrate",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.error || "Review migration failed."
      );
    }

    setMigrationResult(result);

    // Refresh the public reviews list after migration.
    await fetchReviews();

    alert(
      `Migration completed successfully.\n` +
      `Migrated reviews: ${result.migratedCount}`
    );
  } catch (error) {
    console.error("Review migration execution error:", error);

    setPreviewError(
      error instanceof Error
        ? error.message
        : "Review migration failed."
    );
  } finally {
    setMigrationExecuting(false);
  }
};


 useEffect(() => {
  if (loading || !user) return;

  if (user.email !== ADMIN_EMAIL) return;

  fetchReviews();
}, [user, loading]);
  const deleteReview = async (id: string) => {
  if (!user) return;

  if (!confirm("Delete this review?")) return;

  try {
    const token = await user.getIdToken();

    const response = await fetch("/api/reviews", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        reviewId: id,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Failed to delete review."
      );
    }

    setReviews((prevReviews) =>
      prevReviews.filter((review) => review.id !== id)
    );

    alert("Review deleted successfully!");
  } catch (error) {
    console.error("Delete review error:", error);

    alert(
      error instanceof Error
        ? error.message
        : "Failed to delete review."
    );
  }
};
  const existingProductReviews = reviews.filter(
  (review: any) => review.productExists
);

const deletedProductReviews = reviews.filter(
  (review: any) => !review.productExists
);

  return (
    <>
      <Navbar />

      <div className="max-w-7xl mx-auto p-10">
  <div className="flex gap-8">

    <AdminSidebar />

    <div className="flex-1">

      <h1 className="text-4xl font-bold text-pink-600 mb-8">
        Manage Reviews
      </h1>
      <div className="mb-8 border rounded-xl p-6 bg-white shadow-sm">
  <h2 className="text-xl font-bold mb-3">
    Review Privacy Migration
  </h2>

  <p className="text-gray-600 text-sm mb-4">
    This read-only preview checks existing review identity data.
    It does not modify Firestore.
  </p>

  <button
    onClick={previewReviewMigration}
    disabled={previewLoading}
    className="bg-pink-600 text-white px-5 py-3 rounded-lg hover:bg-pink-700 disabled:opacity-50"
  >
    {previewLoading ? "Checking..." : "Preview Migration"}
  </button>

  <button
  onClick={executeReviewMigration}
  disabled={
    migrationExecuting ||
    previewLoading ||
    !migrationPreview ||
    !migrationPreview.safeToMigrate ||
    migrationPreview.eligibleCount === 0
  }
  className="ml-3 bg-green-600 text-white px-5 py-3 rounded-lg hover:bg-green-700 disabled:opacity-50"
>
  {migrationExecuting
    ? "Migrating..."
    : "Execute Migration"}
</button>

{migrationResult && (
  <div className="mt-5 rounded-lg border border-green-300 p-4">
    <h3 className="font-bold text-green-700">
      Migration Completed
    </h3>

    <p>
      Migrated Reviews: {migrationResult.migratedCount}
    </p>

    <p>
      Total Reviews Checked: {migrationResult.totalReviewsChecked}
    </p>
  </div>
)}

  {previewError && (
    <p className="text-red-600 mt-4">
      {previewError}
    </p>
  )}

  {migrationPreview && (
    <div className="mt-5 space-y-2 text-sm">
      <p>
        Total Reviews: <strong>{migrationPreview.totalReviews}</strong>
      </p>

      <p>
        Eligible Reviews: <strong>{migrationPreview.eligibleCount}</strong>
      </p>

      <p>
        Already Private Records: <strong>{migrationPreview.alreadyPrivateCount}</strong>
      </p>

      <p>
        Missing Private User IDs: <strong>{migrationPreview.missingUserIdCount}</strong>
      </p>

      <p>
        Missing Private Emails: <strong>{migrationPreview.missingEmailCount}</strong>
      </p>

      <p>
        Identity Conflicts: <strong>{migrationPreview.conflictCount}</strong>
      </p>

      <p className="font-bold mt-3">
        {migrationPreview.safeToMigrate
          ? "No identity conflicts detected in this preview."
          : "Warning: Identity conflicts detected. Do not migrate yet."}
      </p>
    </div>
  )}
</div>

      
{reviewsLoading ? (
  <p>Loading Reviews...</p>
) : reviews.length === 0 ? (
  <p>No Reviews Found.</p>
) : (
  <div className="space-y-10">

    {/* Existing Product Reviews */}
    <section>
      <h2 className="text-2xl font-bold text-green-600 mb-5">
        Existing Product Reviews ({existingProductReviews.length})
      </h2>

      {existingProductReviews.length === 0 ? (
        <p className="text-gray-500">No existing product reviews.</p>
      ) : (
        <div className="space-y-6">
          {existingProductReviews.map((review: any) => (
            <div key={review.id} className="border rounded-xl p-6 shadow">
              <h3 className="font-bold text-xl">{review.name}</h3>

              <p className="text-sm text-gray-500 mt-2">
                Product: {review.productName || "Unknown Product"}
              </p>

              <p className="text-xs text-gray-400">
                Product ID: {review.productId || "Not available"}
              </p>

              <p className="text-green-600 text-sm mt-1">
                Product Exists
              </p>

              <p className="text-yellow-500 mt-2">
                {"⭐".repeat(Number(review.rating) || 0)}
              </p>

              <p className="text-gray-600 mt-3">{review.comment}</p>

              <button
                onClick={() => deleteReview(review.id)}
                className="mt-5 bg-red-600 text-white px-5 py-2 rounded-lg hover:bg-red-700"
              >
                Delete Review
              </button>
            </div>
          ))}
        </div>
      )}
    </section>

    {/* Deleted Product Reviews */}
    <section>
      <h2 className="text-2xl font-bold text-red-600 mb-5">
        Deleted Product Reviews ({deletedProductReviews.length})
      </h2>

      {deletedProductReviews.length === 0 ? (
        <p className="text-gray-500">No deleted product reviews.</p>
      ) : (
        <div className="space-y-6">
          {deletedProductReviews.map((review: any) => (
            <div key={review.id} className="border border-red-200 rounded-xl p-6 shadow">
              <h3 className="font-bold text-xl">{review.name}</h3>

              <p className="text-sm text-gray-500 mt-2">
                Product: {review.productName || "Unknown Product"}
              </p>

              <p className="text-xs text-gray-400">
                Product ID: {review.productId || "Not available"}
              </p>

              <p className="text-red-600 text-sm mt-1">
                Product Deleted / Not Found
              </p>

              <p className="text-yellow-500 mt-2">
                {"⭐".repeat(Number(review.rating) || 0)}
              </p>

              <p className="text-gray-600 mt-3">{review.comment}</p>

              <button
                onClick={() => deleteReview(review.id)}
                className="mt-5 bg-red-600 text-white px-5 py-2 rounded-lg hover:bg-red-700"
              >
                Delete Review
              </button>
            </div>
          ))}
        </div>
      )}
    </section>

  </div>
)}

       </div>
      </div>
    </div>
      <Footer />
    </>
  );
}