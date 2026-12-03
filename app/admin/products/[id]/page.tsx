
"use client";

import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { db } from "../../../lib/firebase";
import {
  doc,
  getDoc,
  writeBatch,
  deleteField,
} from "firebase/firestore";
import { logActivity } from "../../../lib/activityLogger";
import { useAuth } from "../../../context/AuthContext";

const ADMIN_EMAIL = "shazifyofficial@gmail.com";

function isValidHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export default function EditProductPage() {
  const { user, loading: authLoading } = useAuth();

  const params = useParams();
  const router = useRouter();

  const productId =
    typeof params.id === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(params.id)
      ? params.id
      : null;

  const isVerifiedAdmin =
    !!user &&
    user.email === ADMIN_EMAIL &&
    user.emailVerified;

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");

  const [image, setImage] = useState("");
  const [images, setImages] = useState<string[]>([]);

  const [price, setPrice] = useState("");
  const [oldPrice, setOldPrice] = useState("");
  const [rating, setRating] = useState("");
  const [description, setDescription] = useState("");

  const [pinterestTitle, setPinterestTitle] = useState("");
  const [pinterestDescription, setPinterestDescription] = useState("");

  const [affiliateLink, setAffiliateLink] = useState("");
  const [stock, setStock] = useState("");

  const [isDeal, setIsDeal] = useState(false);

  const [loading, setLoading] = useState(true);
  const [productFound, setProductFound] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (!isVerifiedAdmin) {
      router.replace("/");
    }
  }, [user, authLoading, router, isVerifiedAdmin]);

  // Fetch Product
  useEffect(() => {
    if (authLoading) return;

    if (!isVerifiedAdmin) {
      setLoading(false);
      return;
    }

    if (!productId) {
      console.error("Invalid product ID.");
      setLoading(false);
      return;
    }

    let active = true;

    const fetchProduct = async () => {
      try {
        const productRef = doc(db, "products", productId);
        const privateProductRef = doc(
          db,
          "privateProductData",
          productId
        );

        const [productSnap, privateProductSnap] = await Promise.all([
          getDoc(productRef),
          getDoc(privateProductRef),
        ]);

        if (!active) return;

        if (!productSnap.exists()) {
          setProductFound(false);
          return;
        }

        const data = productSnap.data();

        setProductFound(true);

        setName(data.name || "");
        setSku(
          privateProductSnap.data()?.markazSku ||
          data.sku ||
          ""
        );
        setCategory(data.category || "");

        setImage(data.image || "");

        if (Array.isArray(data.images) && data.images.length > 0) {
          setImages(data.images);
        } else if (data.image) {
          setImages([data.image]);
        } else {
          setImages([]);
        }

        setPrice(data.price?.toString() || "");
        setOldPrice(data.oldPrice?.toString() || "");
        setRating(data.rating?.toString() || "");
        setDescription(data.description || "");

        setPinterestTitle(data.pinterestTitle || "");
        setPinterestDescription(data.pinterestDescription || "");

        setAffiliateLink(data.affiliateLink || "");
        setStock(data.stock?.toString() || "");

        setIsDeal(data.isDeal === true);
      } catch (error) {
        console.error("FETCH PRODUCT ERROR:", error);
        alert("Unable to load product information.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchProduct();

    return () => {
      active = false;
    };
  }, [productId, authLoading, isVerifiedAdmin]);

  // Activity logging should not affect product update success.
  const recordActivity = async (message: string) => {
    try {
      await logActivity(message);
    } catch (error) {
      console.error("Activity logging failed:", error);
    }
  };

  // Update Image
  const handleImageChange = (index: number, value: string) => {
    setImages((prevImages) => {
      const updatedImages = [...prevImages];
      updatedImages[index] = value;
      return updatedImages;
    });
  };

  // Add Image Field
  const handleAddImage = () => {
    if (images.length >= 4) {
      alert("You can add maximum 4 images.");
      return;
    }

    setImages((prevImages) => [...prevImages, ""]);
  };

  // Remove Image
  const handleRemoveImage = (index: number) => {
    setImages((prevImages) =>
      prevImages.filter((_, imageIndex) => imageIndex !== index)
    );
  };

  // Update Product
  const handleUpdateProduct = async () => {
    if (saving) return;

    if (authLoading || !isVerifiedAdmin) {
      alert("Verified admin access required.");
      return;
    }

    if (!productId) {
      alert("Invalid product ID.");
      return;
    }

    if (!name.trim()) {
      alert("Please enter product name.");
      return;
    }

    if (!category.trim()) {
      alert("Please enter product category.");
      return;
    }

    const numericPrice = Number(price);
    const numericOldPrice = oldPrice.trim() === "" ? null : Number(oldPrice);
    const numericRating = Number(rating);
    const numericStock = Number(stock);

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      alert("Please enter a valid product price.");
      return;
    }

    if (
      numericOldPrice !== null &&
      (!Number.isFinite(numericOldPrice) || numericOldPrice <= 0)
    ) {
      alert("Please enter a valid old price.");
      return;
    }

    if (
      !Number.isFinite(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      alert("Rating must be between 1 and 5.");
      return;
    }

    if (
      !Number.isInteger(numericStock) ||
      numericStock < 0
    ) {
      alert("Stock must be a valid non-negative whole number.");
      return;
    }

    const cleanImages = images
      .map((img) => img.trim())
      .filter((img) => img !== "");

    if (cleanImages.length > 4) {
      alert("You can keep maximum 4 product images.");
      return;
    }

    if (cleanImages.some((img) => !isValidHttpsUrl(img))) {
      alert("All product images must be valid HTTPS URLs.");
      return;
    }

    const mainImage = cleanImages[0] || image.trim();

    if (!mainImage || !isValidHttpsUrl(mainImage)) {
      alert("Please provide a valid HTTPS main product image URL.");
      return;
    }

    const cleanAffiliateLink = affiliateLink.trim();

    if (
      cleanAffiliateLink &&
      !isValidHttpsUrl(cleanAffiliateLink)
    ) {
      alert("Affiliate link must be a valid HTTPS URL.");
      return;
    }

    if (sku.trim().length > 100) {
      alert("Markaz SKU cannot exceed 100 characters.");
      return;
    }

    setSaving(true);

    try {
      const productRef = doc(db, "products", productId);

      const privateProductRef = doc(
        db,
        "privateProductData",
        productId
      );

      // Confirm product still exists before updating.
      const productSnap = await getDoc(productRef);

      if (!productSnap.exists()) {
        throw new Error("Product no longer exists.");
      }

      const batch = writeBatch(db);

      // Update public product.
      // Markaz SKU remains private.
      batch.update(productRef, {
        name: name.trim(),
        category: category.trim(),

        image: mainImage,
        images: cleanImages,

        price: numericPrice,
        oldPrice: numericOldPrice,
        rating: numericRating,
        stock: numericStock,

        description: description.trim(),

        pinterestTitle: pinterestTitle.trim(),
        pinterestDescription: pinterestDescription.trim(),

        affiliateLink: cleanAffiliateLink,

        isDeal,
        updatedAt: new Date(),

        sku: deleteField(),
      });

      // Save Markaz SKU privately.
      batch.set(
        privateProductRef,
        {
          shazifyProductId: productId,
          markazSku: sku.trim().toUpperCase() || null,
          updatedAt: new Date(),
        },
        { merge: true }
      );

      // Commit both changes together.
      await batch.commit();

      await recordActivity(`Product Updated: ${name.trim()}`);

      alert("Product Updated Successfully!");

      router.push("/admin/products");
    } catch (error) {
      console.error("Update product error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Failed to update product."
      );
    } finally {
      setSaving(false);
    }
  };

  // UI guards
  if (authLoading || loading) {
    return (
      <p className="text-center p-10">
        Checking admin access and loading product...
      </p>
    );
  }

  if (!isVerifiedAdmin) {
    return null;
  }

  if (!productId) {
    return (
      <p className="text-center p-10">
        Invalid product ID.
      </p>
    );
  }

  if (!productFound) {
    return (
      <p className="text-center p-10">
        Product not found.
      </p>
    );
  }

  return (
    <>
      <Navbar />

      <div className="max-w-3xl mx-auto p-10">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <h1 className="text-4xl font-bold text-pink-600 mb-8">
            Edit Product
          </h1>

          <div className="space-y-5">
            {/* Product Name */}
            <input
              type="text"
              placeholder="Product Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Markaz SKU */}
            <div>
              <label className="block font-semibold mb-2">
                Markaz SKU Code
              </label>

              <input
                type="text"
                placeholder="Enter Markaz SKU"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full border p-3 rounded-lg"
              />
            </div>

            {/* Category */}
            <input
              type="text"
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Product Images */}
            <div className="border rounded-xl p-5">
              <h2 className="font-bold text-xl mb-2">
                Product Images
              </h2>

              <p className="text-gray-500 text-sm mb-5">
                You can keep up to 4 product images. The first image is the main
                product image.
              </p>

              {images.map((img, index) => (
                <div key={index} className="mb-5">
                  <label className="block font-semibold mb-2">
                    {index === 0
                      ? "Main Product Image"
                      : `Product Image ${index + 1}`}
                  </label>

                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={img}
                      onChange={(e) =>
                        handleImageChange(index, e.target.value)
                      }
                      placeholder="Image URL"
                      className="flex-1 border p-3 rounded-lg"
                    />

                    {images.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(index)}
                        className="bg-red-500 text-white px-4 rounded-lg hover:bg-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {img && (
                    <div className="mt-3">
                      <img
                        src={img}
                        alt={`Product image ${index + 1}`}
                        className="w-24 h-24 object-cover rounded-lg border"
                      />
                    </div>
                  )}
                </div>
              ))}
              {images.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddImage}
                  className="w-full border-2 border-dashed border-pink-400 text-pink-600 py-3 rounded-lg hover:bg-pink-50"
                >
                  + Add Another Image
                </button>
              )}
            </div>

            {/* Price */}
            <input
              type="number"
              placeholder="Price"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Old Price */}
            <input
              type="number"
              placeholder="Old Price"
              min="0"
              step="0.01"
              value={oldPrice}
              onChange={(e) => setOldPrice(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Rating */}
            <input
              type="number"
              placeholder="Rating"
              min="1"
              max="5"
              step="0.1"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Stock */}
            <input
              type="number"
              placeholder="Stock"
              min="0"
              step="1"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full border p-3 rounded-lg"
            />

            {/* Description */}
            <textarea
              placeholder="Product Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border p-3 rounded-lg h-32"
            />

            {/* Pinterest Title */}
            <div>
              <label className="block font-semibold mb-2">
                Pinterest Title
              </label>

              <input
                type="text"
                value={pinterestTitle}
                onChange={(e) => setPinterestTitle(e.target.value)}
                placeholder="Best Wireless Headphones Under $100 | Shazify"
                className="w-full border rounded-xl p-3"
              />
            </div>

            {/* Pinterest Description */}
            <div>
              <label className="block font-semibold mb-2">
                Pinterest Description
              </label>

              <textarea
                value={pinterestDescription}
                onChange={(e) =>
                  setPinterestDescription(e.target.value)
                }
                placeholder="Write SEO-friendly Pinterest description..."
                className="w-full border rounded-xl p-3 h-32"
              />
            </div>

            {/* Affiliate Link */}
            <div>
              <label className="block font-semibold mb-2">
                AliExpress Affiliate Link
              </label>

              <input
                type="text"
                value={affiliateLink}
                onChange={(e) => setAffiliateLink(e.target.value)}
                placeholder="https://s.click.aliexpress.com/..."
                className="w-full border rounded-xl p-3"
              />
            </div>

            {/* Deals */}
            <div className="border rounded-xl p-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDeal}
                  onChange={(e) => setIsDeal(e.target.checked)}
                  className="w-5 h-5"
                />

                <span className="font-semibold">
                  🔥 Add this product to Deals
                </span>
              </label>

              <p className="text-sm text-gray-500 mt-2 ml-8">
                Checked = product appears on the Deals page.
              </p>
            </div>

            {/* Update */}
            <button
              type="button"
              onClick={handleUpdateProduct}
              disabled={saving}
              className="w-full bg-pink-600 text-white py-3 rounded-xl hover:bg-pink-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? "Updating Product..." : "Update Product"}
            </button>
          </div>
        </div>
      </div>

      <Footer />
    </>
  );
}
