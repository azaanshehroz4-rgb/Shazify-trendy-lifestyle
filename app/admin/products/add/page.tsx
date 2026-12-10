
"use client";

import Navbar from "../../../components/Navbar";
import { upload } from "@imagekit/javascript";
import Footer from "../../../components/Footer";
import { db } from "../../../lib/firebase";
import { collection, doc, writeBatch } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../context/AuthContext";
import { useEffect, useState, useRef } from "react";
import { logActivity } from "../../../lib/activityLogger";
import {
  PRODUCT_CATEGORIES,
  getSubcategories,
  isValidParentCategory,
  isValidSubcategory,
} from "../../../lib/productCategories";

type SizeRow = {
  name: string;
  stock: string;
};

export default function AddProductPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  // Product fields
  const [stock, setStock] = useState("");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [parentCategory, setParentCategory] = useState("");
const [subcategory, setSubcategory] = useState("");

const category = subcategory || parentCategory;

const availableSubcategories = getSubcategories(parentCategory);

  // Individual size inventory
  const [sizes, setSizes] = useState<SizeRow[]>([]);

  // Prices are entered in PKR
  const [price, setPrice] = useState("");
  const [oldPrice, setOldPrice] = useState("");
  const [weight, setWeight] = useState("");

  const [rating, setRating] = useState("");
  const [description, setDescription] = useState("");

  // Pinterest
  const [pinterestTitle, setPinterestTitle] = useState("");
  const [pinterestDescription, setPinterestDescription] = useState("");

  // Affiliate
  const [affiliateLink, setAffiliateLink] = useState("");

  // Deals
  const [isDeal, setIsDeal] = useState(false);

  // Images
  const [images, setImages] = useState<string[]>([
    "",
    "",
    "",
    "",
  ]);

  const [uploading, setUploading] = useState(false);
  const submittingRef = useRef(false);

  const ADMIN_EMAIL = "shazifyofficial@gmail.com";

  // --------------------------------
  // Authentication
  // --------------------------------

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.push("/login?redirect=/admin/products/add");
      return;
    }

    if (user.email !== ADMIN_EMAIL) {
      router.push("/");
    }
  }, [user, loading, router]);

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

      return total +
        (Number.isSafeInteger(quantity) && quantity >= 0
          ? quantity
          : 0);
    },
    0
  );

  // --------------------------------
  // Image Selection
  // --------------------------------

  const handleImageUpload = async (
    index: number,
    file: File
  ) => {
    try {
      setUploading(true);

      // Get secure authentication parameters from our server
      const authResponse = await fetch("/api/imagekit/auth");

      if (!authResponse.ok) {
        throw new Error("Failed to get ImageKit authentication.");
      }

      const authData = await authResponse.json();

      // Upload image to ImageKit
      const result = await upload({
        file,
        fileName: `${Date.now()}-${file.name}`,
        folder: "/shazify/products",

        publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,

        token: authData.token,
        expire: authData.expire,
        signature: authData.signature,
      });

      if (!result.url) {
        throw new Error("ImageKit did not return an image URL.");
      }

      // Save uploaded URL in the selected image slot
      setImages((prev) => {
        const updated = [...prev];
        updated[index] = result.url!;
        return updated;
      });

    } catch (error) {
      console.error("Image upload error:", error);
      alert("Image upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  // --------------------------------
  // Add Product
  // --------------------------------

  const handleAddProduct = async () => {
    // Prevent double submission
    if (submittingRef.current) {
      return;
    }

    if (uploading) {
      alert("Please wait until image upload finishes.");
      return;
    }

    // --------------------------------
    // Basic validation
    // --------------------------------

    if (!name.trim()) {
      alert("Please enter product name.");
      return;
    }

   if (!parentCategory || !isValidParentCategory(parentCategory)) {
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

    if (
      !price.trim() ||
      !Number.isFinite(Number(price)) ||
      Number(price) <= 0
    ) {
      alert("Please enter a valid product price in PKR.");
      return;
    }

    if (
      !oldPrice.trim() ||
      !Number.isFinite(Number(oldPrice)) ||
      Number(oldPrice) <= 0
    ) {
      alert("Please enter a valid old price in PKR.");
      return;
    }

    if (Number(oldPrice) < Number(price)) {
      alert(
        "Old price should be greater than or equal to the current price."
      );
      return;
    }

    if (
      !rating.trim() ||
      !Number.isFinite(Number(rating)) ||
      Number(rating) < 1 ||
      Number(rating) > 5
    ) {
      alert("Rating must be between 1 and 5.");
      return;
    }

    // --------------------------------
    // Validate size inventory OR normal stock
    // --------------------------------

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
        alert("Size names cannot be longer than 30 characters.");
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
      if (
        !stock.trim() ||
        !Number.isSafeInteger(Number(stock)) ||
        Number(stock) < 0
      ) {
        alert("Please enter a valid whole-number stock quantity.");
        return;
      }

      finalStock = Number(stock);
    }

    if (weight && (
      !Number.isFinite(Number(weight)) ||
      Number(weight) <= 0
    )) {
      alert("Product weight must be greater than 0 kg.");
      return;
    }

    // Remove empty image slots
    const cleanImages = images
      .map((img) => img.trim())
      .filter((img) => img !== "");

    if (cleanImages.length === 0) {
      alert("Please upload at least one product image.");
      return;
    }

    submittingRef.current = true;

    try {
      setUploading(true);

      // --------------------------------
      // Save Product
      // --------------------------------

      // Generate Shazify Product ID
      const productRef = doc(collection(db, "products"));

      // Private Markaz SKU document
      const privateProductRef = doc(
        db,
        "privateProductData",
        productRef.id
      );

      // Create atomic batch
      const batch = writeBatch(db);

      // Public product data
      // IMPORTANT: Markaz SKU is NOT included here.
      batch.set(productRef, {
       name: name.trim(),
       parentCategory: parentCategory.trim(),
       subcategory: subcategory.trim(),
       category: category.trim(),

        // Main image
        image: cleanImages[0],

        // All product images
        images: cleanImages,

        price: Number(price),
        oldPrice: Number(oldPrice),
        currency: "PKR",

        weight: weight.trim() ? Number(weight) : null,

        rating: Number(rating),

        // Overall stock:
        // For sized products, this is the sum of all size quantities.
        // For normal products, this is the manually entered stock.
        stock: finalStock,

        // Individual size inventory
        sizes: cleanSizes,

        description: description.trim(),

        pinterestTitle: pinterestTitle.trim(),
        pinterestDescription: pinterestDescription.trim(),

        affiliateLink: affiliateLink.trim(),

        isDeal,

        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Private data: Admin only
      batch.set(privateProductRef, {
        shazifyProductId: productRef.id,
        markazSku: sku.trim().toUpperCase() || null,
        updatedAt: new Date(),
      });

      // Save both documents together
      await batch.commit();

      await logActivity(`Product Added: ${name}`);

      alert("Product Added Successfully!");

      router.push("/admin/products");

    } catch (error) {
      console.error("Add product error:", error);

      alert("Failed to add product.");

    } finally {
      setUploading(false);
      submittingRef.current = false;
    }
  };

  // --------------------------------
  // UI
  // --------------------------------

  return (
    <>
      <Navbar />

      <div className="max-w-3xl mx-auto p-10">

        <h1 className="text-4xl font-bold text-pink-600 mb-8">
          Add New Product
        </h1>

        <div className="bg-white rounded-2xl shadow-lg p-8">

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
                placeholder="Enter Markaz SKU (Example: 123456789)"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full border p-3 rounded-lg"
              />

              <p className="text-sm text-gray-500 mt-1">
                Enter the original SKU code from Markaz.
              </p>
            </div>

           {/* Parent Category */}

<div>
  <label className="block font-semibold mb-2">
    Parent Category
  </label>

  <select
    value={parentCategory}
    disabled={uploading}
    onChange={(e) => {
      setParentCategory(e.target.value);
      setSubcategory("");
    }}
    className="w-full border p-3 rounded-lg"
  >
    <option value="">Select Parent Category</option>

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
      disabled={uploading}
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
                Upload up to 4 product images. The first image will be the main product image.
              </p>

              {images.map((img, index) => (
                <div key={index} className="mb-6">

                  <label className="block font-semibold mb-2">
                    {index === 0
                      ? "Main Product Image"
                      : `Product Image ${index + 1}`}
                  </label>

                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];

                      if (file) {
                        handleImageUpload(index, file);
                      }
                    }}
                    className="w-full border p-3 rounded-lg"
                  />

                  {img && (
                    <div className="mt-3">
                      <img
                        src={img}
                        alt={`Product image ${index + 1}`}
                        className="w-32 h-32 object-cover rounded-lg border"
                      />
                    </div>
                  )}

                </div>
              ))}

            </div>

            {/* Price */}

            <div>
              <label className="block font-semibold mb-2">
                Price (PKR)
              </label>

              <input
                type="number"
                placeholder="Example: 7000"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                min="0"
                className="w-full border p-3 rounded-lg"
              />

              <p className="text-sm text-gray-500 mt-1">
                Enter product price in Pakistani Rupees.
              </p>
            </div>

            {/* Old Price */}

            <div>
              <label className="block font-semibold mb-2">
                Old Price (PKR)
              </label>

              <input
                type="number"
                placeholder="Example: 8500"
                value={oldPrice}
                onChange={(e) => setOldPrice(e.target.value)}
                min="0"
                className="w-full border p-3 rounded-lg"
              />

              <p className="text-sm text-gray-500 mt-1">
                Enter original/old price in Pakistani Rupees.
              </p>
            </div>

            {/* Product Weight */}

            <div>
              <label className="block font-semibold mb-2">
                Product Weight (kg)
              </label>

              <input
                type="number"
                placeholder="Example: 0.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                min="0.01"
                step="0.01"
                className="w-full border p-3 rounded-lg"
              />

              <p className="text-sm text-gray-500 mt-1">
                Enter product weight in kilograms. Example: 0.5 kg
              </p>
            </div>

            {/* Rating */}

            <input
              type="number"
              placeholder="Rating (1-5)"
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
                Optional. Add sizes for products such as shoes and clothes.
                Each size has its own stock quantity. Leave this section empty
                for products that do not have sizes.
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
                          disabled={uploading}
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
                          disabled={uploading}
                          onChange={(e) =>
                            updateSize(index, "stock", e.target.value)
                          }
                          className="w-full border p-2 rounded-lg"
                        />
                      </div>

                      <div className="col-span-2 pt-5">
                        <button
                          type="button"
                          disabled={uploading}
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
                disabled={uploading || sizes.length >= 50}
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
                    This total is calculated automatically from all size quantities.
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
                  placeholder="Enter total stock"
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

            <div className="mb-6">

              <label className="block font-semibold mb-2">
                Pinterest Title
              </label>

              <input
                type="text"
                value={pinterestTitle}
                onChange={(e) =>
                  setPinterestTitle(e.target.value)
                }
                placeholder="Best Wireless Headphones Under $100 | Shazify"
                className="w-full border rounded-xl p-3"
              />

            </div>

            {/* Pinterest Description */}

            <div className="mb-6">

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

            <div className="mb-6">

              <label className="block font-semibold mb-2">
                AliExpress Affiliate Link
              </label>

              <input
                type="text"
                value={affiliateLink}
                onChange={(e) =>
                  setAffiliateLink(e.target.value)
                }
                placeholder="https://s.click.aliexpress.com/..."
                className="w-full border rounded-xl p-3"
              />

            </div>

            {/* Deals Checkbox */}

            <div className="border rounded-xl p-4">

              <label className="flex items-center gap-3 cursor-pointer">

                <input
                  type="checkbox"
                  checked={isDeal}
                  onChange={(e) =>
                    setIsDeal(e.target.checked)
                  }
                  className="w-5 h-5"
                />

                <span className="font-semibold">
                  🔥 Add this product to Deals
                </span>

              </label>

              <p className="text-sm text-gray-500 mt-2 ml-8">
                Only products selected here will appear on the Deals page.
              </p>

            </div>

            {/* Save Button */}

            <button
              onClick={handleAddProduct}
              disabled={uploading}
              className="w-full bg-pink-600 text-white py-3 rounded-xl hover:bg-pink-700 disabled:opacity-50"
            >
              {uploading
                ? "Saving Product..."
                : "Save Product"}
            </button>

          </div>

        </div>

      </div>

      <Footer />
    </>
  );
}
