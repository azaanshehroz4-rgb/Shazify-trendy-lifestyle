
"use client";

import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { db } from "../../../lib/firebase";
import {
  doc,
  getDoc,
} from "firebase/firestore";
import { logActivity } from "../../../lib/activityLogger";
import { useAuth } from "../../../context/AuthContext";
import {
  PRODUCT_CATEGORIES,
  getSubcategories,
  isValidParentCategory,
  isValidSubcategory,
} from "../../../lib/productCategories";
const ADMIN_EMAIL = "shazifyofficial@gmail.com";

type SizeRow = {
  name: string;
  stock: string;
};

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
  const [parentCategory, setParentCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [legacyCategory, setLegacyCategory] = useState("");

  const category = subcategory || parentCategory;

  const availableSubcategories = getSubcategories(parentCategory);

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

  // Individual size inventory
  const [sizes, setSizes] = useState<SizeRow[]>([]);

  const [isDeal, setIsDeal] = useState(false);

  const [loading, setLoading] = useState(true);
  const [productFound, setProductFound] = useState(false);
  const [saving, setSaving] = useState(false);

  // --------------------------------
  // Authentication
  // --------------------------------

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

  // --------------------------------
  // Fetch Product
  // --------------------------------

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

        const savedCategory =
  typeof data.category === "string"
    ? data.category.trim()
    : "";

const savedParentCategory =
  typeof data.parentCategory === "string"
    ? data.parentCategory.trim()
    : "";

const savedSubcategory =
  typeof data.subcategory === "string"
    ? data.subcategory.trim()
    : "";

if (isValidParentCategory(savedParentCategory)) {
  setParentCategory(savedParentCategory);

  setSubcategory(
    isValidSubcategory(savedParentCategory, savedSubcategory)
      ? savedSubcategory
      : ""
  );

  setLegacyCategory("");
} else if (isValidParentCategory(savedCategory)) {
  // Old product: category itself was the parent category.
  setParentCategory(savedCategory);
  setSubcategory("");
  setLegacyCategory("");
} else {
  const matchingParent = Object.entries(PRODUCT_CATEGORIES).find(
    ([, subcategories]) =>
      subcategories.includes(savedCategory as never)
  );

  if (matchingParent) {
    // Old product: category contained only the subcategory.
    setParentCategory(matchingParent[0]);
    setSubcategory(savedCategory);
    setLegacyCategory("");
  } else {
    // Preserve categories that are not in the current category list.
    setParentCategory(savedCategory);
    setSubcategory("");
    setLegacyCategory(savedCategory);
  }
}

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

        // Load existing size inventory.
        // Keep malformed entries visible so validation can catch them
        // instead of silently discarding existing data.
        if (Array.isArray(data.sizes)) {
          setSizes(
            data.sizes.map((size: any) => ({
              name:
                typeof size?.name === "string"
                  ? size.name
                  : "",
              stock:
                size?.stock === undefined || size?.stock === null
                  ? ""
                  : String(size.stock),
            }))
          );
        } else {
          setSizes([]);
        }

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

  // --------------------------------
  // Size Management
  // --------------------------------

  const addSize = () => {
    if (sizes.length >= 50) {
      alert("You can add a maximum of 50 sizes.");
      return;
    }

    setSizes((prev) => [
      ...prev,
      { name: "", stock: "0" },
    ]);
  };

  const updateSize = (
    index: number,
    field: keyof SizeRow,
    value: string
  ) => {
    setSizes((prev) =>
      prev.map((size, i) =>
        i === index
          ? { ...size, [field]: value }
          : size
      )
    );
  };

  const removeSize = (index: number) => {
    setSizes((prev) =>
      prev.filter((_, i) => i !== index)
    );
  };

  const totalSizeStock = sizes.reduce(
    (total, size) => {
      const quantity = Number(size.stock);

      return (
        total +
        (
          Number.isSafeInteger(quantity) && quantity >= 0
            ? quantity
            : 0
        )
      );
    },
    0
  );

  // --------------------------------
  // Activity Logging
  // --------------------------------

  // Activity logging should not affect product update success.
  const recordActivity = async (message: string) => {
    try {
      await logActivity(message);
    } catch (error) {
      console.error("Activity logging failed:", error);
    }
  };

  // --------------------------------
  // Update Image
  // --------------------------------

  const handleImageChange = (index: number, value: string) => {
    setImages((prevImages) => {
      const updatedImages = [...prevImages];
      updatedImages[index] = value;
      return updatedImages;
    });
  };

  // --------------------------------
  // Add Image Field
  // --------------------------------

  const handleAddImage = () => {
    if (images.length >= 4) {
      alert("You can add maximum 4 images.");
      return;
    }

    setImages((prevImages) => [...prevImages, ""]);
  };

  // --------------------------------
  // Remove Image
  // --------------------------------

  const handleRemoveImage = (index: number) => {
    setImages((prevImages) =>
      prevImages.filter((_, imageIndex) => imageIndex !== index)
    );
  };

  // --------------------------------
  // Update Product
  // --------------------------------

const handleUpdateProduct = async () => {
  if (saving) return;

  if (authLoading || !isVerifiedAdmin || !user) {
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

 if (!parentCategory.trim()) {
  alert("Please select a parent category.");
  return;
}

if (
  !isValidParentCategory(parentCategory) &&
  parentCategory !== legacyCategory
) {
  alert("Please select a valid parent category.");
  return;
}

if (
  availableSubcategories.length > 0 &&
  (
    !subcategory ||
    !isValidSubcategory(parentCategory, subcategory)
  )
) {
  alert("Please select a valid subcategory.");
  return;
}

if (
  availableSubcategories.length === 0 &&
  subcategory
) {
  alert("Invalid subcategory selected.");
  return;
}

  const numericPrice = Number(price);
  const numericOldPrice =
    oldPrice.trim() === "" ? null : Number(oldPrice);
  const numericRating = Number(rating);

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

  // Validate sizes or normal stock.
  let cleanSizes: { name: string; stock: number }[] = [];
  let finalStock = 0;

  if (sizes.length > 0) {
    if (sizes.length > 50) {
      alert("You can add a maximum of 50 sizes.");
      return;
    }

    const normalizedNames = sizes.map((size) =>
      size.name.trim().toLowerCase()
    );

    if (normalizedNames.some((sizeName) => !sizeName)) {
      alert("Please enter a name for every size.");
      return;
    }

    if (normalizedNames.some((sizeName) => sizeName.length > 30)) {
      alert("Size names cannot exceed 30 characters.");
      return;
    }

    if (
      new Set(normalizedNames).size !== normalizedNames.length
    ) {
      alert("Duplicate sizes are not allowed.");
      return;
    }

    const invalidQuantity = sizes.some((size) => {
      const quantity = Number(size.stock);

      return (
        size.stock.trim() === "" ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0
      );
    });

    if (invalidQuantity) {
      alert(
        "Every size must have a valid whole-number stock quantity (0 or more)."
      );
      return;
    }

    cleanSizes = sizes.map((size) => ({
      name: size.name.trim(),
      stock: Number(size.stock),
    }));

    finalStock = cleanSizes.reduce(
      (total, size) => total + size.stock,
      0
    );

    if (!Number.isSafeInteger(finalStock)) {
      alert("Total size stock is too large.");
      return;
    }
  } else {
    const numericStock = Number(stock);

    if (
      stock.trim() === "" ||
      !Number.isSafeInteger(numericStock) ||
      numericStock < 0
    ) {
      alert("Stock must be a valid non-negative whole number.");
      return;
    }

    finalStock = numericStock;
  }

  // Validate images.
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

  // Validate affiliate link.
  const cleanAffiliateLink = affiliateLink.trim();

  if (
    cleanAffiliateLink &&
    !isValidHttpsUrl(cleanAffiliateLink)
  ) {
    alert("Affiliate link must be a valid HTTPS URL.");
    return;
  }

  // Validate Markaz SKU.
  if (sku.trim().length > 100) {
    alert("Markaz SKU cannot exceed 100 characters.");
    return;
  }

  setSaving(true);

  try {
    // Get a fresh Firebase ID token.
    const token = await user.getIdToken(true);

    const response = await fetch(
      `/api/admin/products/${encodeURIComponent(productId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
         name: name.trim(),
         parentCategory: parentCategory.trim(),
         subcategory: subcategory.trim(),
         category: category.trim(),

          image: mainImage,
          images: cleanImages,

          price: numericPrice,
          oldPrice: numericOldPrice,
          rating: numericRating,

          stock: finalStock,
          sizes: cleanSizes,

          description: description.trim(),

          pinterestTitle: pinterestTitle.trim(),
          pinterestDescription: pinterestDescription.trim(),

          affiliateLink: cleanAffiliateLink,

          isDeal,

          sku: sku.trim().toUpperCase(),
        }),
      }
    );

    let result: {
      success?: boolean;
      message?: string;
    };

    try {
      result = await response.json();
    } catch {
      throw new Error("Invalid server response.");
    }

    if (!response.ok || result.success !== true) {
      throw new Error(
        result.message || "Failed to update product."
      );
    }

    await recordActivity(
      `Product Updated: ${name.trim()}`
    );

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

 
  // --------------------------------
  // UI Guards
  // --------------------------------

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

  // --------------------------------
  // UI
  // --------------------------------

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

           {/* Parent Category */}

<div>
  <label className="block font-semibold mb-2">
    Parent Category
  </label>

  <select
    value={parentCategory}
    disabled={saving}
    onChange={(e) => {
      setParentCategory(e.target.value);
      setSubcategory("");
      setLegacyCategory("");
    }}
    className="w-full border p-3 rounded-lg"
  >
    <option value="">Select Parent Category</option>

    {legacyCategory && (
      <option value={legacyCategory}>
        Existing Category: {legacyCategory}
      </option>
    )}

    {Object.keys(PRODUCT_CATEGORIES).map((item) => (
      <option key={item} value={item}>
        {item}
      </option>
    ))}
  </select>
</div>

{/* Subcategory */}

{parentCategory && availableSubcategories.length > 0 && (
  <div>
    <label className="block font-semibold mb-2">
      Subcategory
    </label>

    <select
      value={subcategory}
      disabled={saving}
      onChange={(e) => setSubcategory(e.target.value)}
      className="w-full border p-3 rounded-lg"
    >
      <option value="">Select Subcategory</option>

      {availableSubcategories.map((item) => (
        <option key={item} value={item}>
          {item}
        </option>
      ))}
    </select>
  </div>
)}

{parentCategory && (
  <p className="text-sm text-gray-500">
    Selected Category: {category}
  </p>
)}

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

            {/* Size-wise Inventory */}

            <div className="border rounded-xl p-5">

              <h2 className="font-bold text-xl mb-2">
                Product Sizes & Individual Stock
              </h2>

              <p className="text-sm text-gray-600 mb-4">
                Add sizes for products such as shoes and clothes.
                Each size has its own stock quantity. Leave this section
                empty for products that do not have sizes.
              </p>

              {sizes.length > 0 && (
                <div className="space-y-3 mb-4">

                  {sizes.map((size, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-12 gap-2 items-center"
                    >

                      <div className="col-span-5">

                        <label className="block text-sm font-medium mb-1">
                          Size
                        </label>

                        <input
                          type="text"
                          placeholder="e.g. 39 or S or XL"
                          value={size.name}
                          disabled={saving}
                          onChange={(e) =>
                            updateSize(index, "name", e.target.value)
                          }
                          maxLength={30}
                          className="w-full border p-2 rounded-lg"
                        />

                      </div>

                      <div className="col-span-5">

                        <label className="block text-sm font-medium mb-1">
                          Quantity
                        </label>

                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="Stock"
                          value={size.stock}
                          disabled={saving}
                          onChange={(e) =>
                            updateSize(index, "stock", e.target.value)
                          }
                          className="w-full border p-2 rounded-lg"
                        />

                      </div>

                      <div className="col-span-2 pt-5">

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => removeSize(index)}
                          className="w-full bg-red-100 text-red-600 py-2 rounded-lg hover:bg-red-200 disabled:opacity-50"
                        >
                          Remove
                        </button>

                      </div>

                    </div>
                  ))}

                </div>
              )}

              <button
                type="button"
                disabled={saving || sizes.length >= 50}
                onClick={addSize}
                className="bg-pink-100 text-pink-700 px-4 py-2 rounded-lg font-semibold hover:bg-pink-200 disabled:opacity-50"
              >
                + Add Size
              </button>

              {sizes.length > 0 && (
                <div className="mt-4 bg-gray-50 rounded-lg p-4">

                  <p className="font-semibold">
                    Total Available Stock: {totalSizeStock}
                  </p>

                  <p className="text-xs text-gray-500 mt-1">
                    Total stock is calculated automatically from all size quantities.
                  </p>

                </div>
              )}

            </div>

            {/* Normal Stock - only when no sizes are configured */}

            {sizes.length === 0 && (
              <div>

                <label className="block font-semibold mb-2">
                  Stock Quantity
                </label>

                <input
                  type="number"
                  placeholder="Stock"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full border p-3 rounded-lg"
                />

                <p className="text-sm text-gray-500 mt-1">
                  Use this field for products that do not have separate sizes.
                </p>

              </div>
            )}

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
