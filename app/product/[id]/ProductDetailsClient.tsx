"use client";


import Image from "next/image";
import { Minus, Plus, Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCart } from "../../hooks/useCart";
import { useWishlist } from "../../context/WishlistContext";
import Link from "next/link";

import { useState, useEffect } from "react";
import {
  collection,
  getDocs,
  addDoc,
  serverTimestamp,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useRecentlyViewed } from "../../context/RecentlyViewedContext";
import { useAuth } from "../../context/AuthContext";
import { formatPrice } from "../../lib/currency";
import { useCurrency } from "../../context/CurrencyContext";

export default function ProductDetails({
  product,
}: {
  product: any;
}) {
  const [quantity, setQuantity] = useState(1);
const [selectedSize, setSelectedSize] = useState("");

 const {
  addToCart,
  clearCart,
} = useCart();
  const {
  addToWishlist,
  removeFromWishlist,
  isInWishlist,
} = useWishlist();
  const { user } = useAuth();
  const { currency } = useCurrency();
  const {
  recentlyViewed,
  addRecentlyViewed,
} = useRecentlyViewed();
  const router = useRouter();
  const [relatedProducts, setRelatedProducts] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [averageRating, setAverageRating] = useState(product.rating);
  const totalReviews = reviews.length;
const hasConfiguredSizes =
  !product.affiliateLink &&
  Array.isArray(product.sizes) &&
  product.sizes.length > 0;

const availableSizes = hasConfiguredSizes
  ? product.sizes.filter(
      (size: any) =>
        size &&
        typeof size.name === "string" &&
        size.name.trim().length > 0 &&
        Number.isSafeInteger(size.stock) &&
        size.stock >= 0
    )
  : [];

const selectedSizeEntry = availableSizes.find(
  (size: any) => size.name === selectedSize
);

const selectedSizeStock = selectedSizeEntry?.stock ?? 0;

useEffect(() => {
  setSelectedSize("");
  setQuantity(1);
}, [product.id]);



  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [sortOption, setSortOption] = useState("Newest");
  const [searchReview, setSearchReview] = useState("");
  const [questions, setQuestions] = useState<any[]>([]);
  const [questionName, setQuestionName] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(product.image);

  const fiveStar = reviews.filter(
  (review: any) => review.rating === 5
).length;

const fourStar = reviews.filter(
  (review: any) => review.rating === 4
).length;

const threeStar = reviews.filter(
  (review: any) => review.rating === 3
).length;

const twoStar = reviews.filter(
  (review: any) => review.rating === 2
).length;

const oneStar = reviews.filter(
  (review: any) => review.rating === 1
).length;

const getPercentage = (count: number) => {
  if (totalReviews === 0) return 0;

  return (count / totalReviews) * 100;
};

const sortedReviews = [...reviews].sort((a: any, b: any) => {
  switch (sortOption) {
    case "Newest":
      return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);

    case "Oldest":
      return (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0);

    case "Highest":
      return b.rating - a.rating;

    case "Lowest":
      return a.rating - b.rating;

    default:
      return 0;
  }
});
const filteredReviews = sortedReviews.filter((review: any) => {
  return (
    review.name
      ?.toLowerCase()
      .includes(searchReview.toLowerCase()) ||
    review.comment
      ?.toLowerCase()
      .includes(searchReview.toLowerCase())
  );
});
useEffect(() => {
  let isActive = true;

  const fetchRelatedProducts = async () => {
    setQuestionsLoading(true);

    // 1. Fetch user's questions independently
    try {
      if (user?.uid) {
        const questionsQuery = query(
          collection(db, "questions"),
          where("userId", "==", user.uid),
          where("productId", "==", product.id)
        );

        const questionSnapshot = await getDocs(questionsQuery);

        const questionData = questionSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        if (isActive) {
          setQuestions(questionData);
        }
      } else if (isActive) {
        setQuestions([]);
      }
    } catch (error) {
      console.error("Questions fetch failed:", error);

      if (isActive) {
        setQuestions([]);
      }
    } finally {
      if (isActive) {
        setQuestionsLoading(false);
      }
    }

    // 2. Fetch reviews independently
    try {
      const token = user ? await user.getIdToken() : null;

      const reviewsResponse = await fetch(
        `/api/reviews?productId=${encodeURIComponent(product.id)}`,
        {
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {},
        }
      );

      const reviewsResult = await reviewsResponse.json();

      if (!reviewsResponse.ok) {
        throw new Error(
          reviewsResult.error || "Failed to load reviews."
        );
      }

      const reviewData = reviewsResult.reviews || [];

      if (isActive) {
        setReviews(reviewData);

        if (reviewData.length > 0) {
          const total = reviewData.reduce(
            (sum: number, review: any) => sum + review.rating,
            0
          );

          setAverageRating(total / reviewData.length);
        } else {
          setAverageRating(product.rating);
        }
      }
    } catch (error) {
      console.error("Reviews fetch failed:", error);
    }

    // 3. Fetch related products independently
    try {
      const snapshot = await getDocs(collection(db, "products"));

      const data = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      const filtered = data.filter((item: any) => {
        return (
          item.category === product.category &&
          item.id !== product.id &&
          item.stock > 0
        );
      });

      if (isActive) {
        setRelatedProducts(filtered);
      }
    } catch (error) {
      console.error("Related products fetch failed:", error);
    }
  };

  fetchRelatedProducts();

  return () => {
    isActive = false;
  };
}, [product, user]);

useEffect(() => {
  addRecentlyViewed(product);
}, [product]);
 const handleAddToCart = () => {
  if (hasConfiguredSizes) {
    if (!selectedSizeEntry) {
      alert("Please select an available size.");
      return;
    }

    if (
      selectedSizeStock <= 0 ||
      quantity > selectedSizeStock
    ) {
      alert("Selected size does not have enough stock.");
      return;
    }

    for (let i = 0; i < quantity; i++) {
      addToCart({
        ...product,
        selectedSize,
        sizeStock: selectedSizeStock,
      });
    }

    return;
  }

  for (let i = 0; i < quantity; i++) {
    addToCart(product);
  }
};

const handleBuyNow = () => {
  if (hasConfiguredSizes) {
    if (!selectedSizeEntry) {
      alert("Please select an available size.");
      return;
    }

    if (
      selectedSizeStock <= 0 ||
      quantity > selectedSizeStock
    ) {
      alert("Selected size does not have enough stock.");
      return;
    }
  }

  clearCart();

  for (let i = 0; i < quantity; i++) {
    if (hasConfiguredSizes) {
      addToCart({
        ...product,
        selectedSize,
        sizeStock: selectedSizeStock,
      });
    } else {
      addToCart(product);
    }
  }

  router.push("/checkout");
};
const handlePinterestShare = () => {
  const pageUrl = window.location.href;

  const imageUrl = product.image?.startsWith("http")
    ? product.image
    : `${window.location.origin}${
        product.image?.startsWith("/")
          ? product.image
          : `/${product.image || ""}`
      }`;

  const description = `${product.name} - ${
    product.description || ""
  }`;

  const pinterestUrl = `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(
    pageUrl
  )}&media=${encodeURIComponent(
    imageUrl
  )}&description=${encodeURIComponent(description)}`;

  window.open(pinterestUrl, "_blank");
};


const handleSubmitReview = async () => {
  if (!user) {
    alert("Please login first.");
    return;
  }

  if (!reviewName.trim() || !reviewComment.trim()) {
    alert("Please fill all fields.");
    return;
  }

  try {
    const token = await user.getIdToken();

    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        productId: product.id,
        name: reviewName.trim(),
        rating: reviewRating,
        comment: reviewComment.trim(),
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to submit review.");
    }

    alert("Review submitted successfully!");

    setReviewName("");
    setReviewRating(5);
    setReviewComment("");

    const refreshResponse = await fetch(
  `/api/reviews?productId=${encodeURIComponent(product.id)}`,
  {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  }
);

const refreshResult = await refreshResponse.json();

if (!refreshResponse.ok) {
  throw new Error(
    refreshResult.error || "Failed to refresh reviews."
  );
}

const refreshedReviews = refreshResult.reviews || [];

setReviews(refreshedReviews);

if (refreshedReviews.length > 0) {
  const total = refreshedReviews.reduce(
    (sum: number, review: any) => sum + review.rating,
    0
  );

  setAverageRating(total / refreshedReviews.length);
} else {
  setAverageRating(product.rating);
}

  } catch (error) {
    console.error("Submit review error:", error);

    alert(
      error instanceof Error
        ? error.message
        : "Failed to submit review."
    );
  }
};

const handleSubmitQuestion = async () => {
  if (!questionName || !questionText) {
    alert("Please fill all fields.");
    return;
  }
  if (!user) {
  alert("Please login to submit a question.");
  return;
}

  try {
    await addDoc(collection(db, "questions"), {
      productId: product.id,
      userId: user.uid,
      email: user.email,
      name: questionName,
      question: questionText,
      answer: "",
      answered: false,
      createdAt: serverTimestamp(),
    });

    alert("Question submitted successfully!");

    setQuestionName("");
    setQuestionText("");

    const questionSnapshot = await getDocs(
  query(
    collection(db, "questions"),
    where("userId", "==", user.uid),
    where("productId", "==", product.id)
  )
);

    const questionData = questionSnapshot.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }))
      .filter((question: any) => question.productId === product.id);

    setQuestions(questionData);

  } catch (error) {
    console.error(error);
    alert("Failed to submit question.");
  }
};


const handleDeleteReview = async (reviewId: string) => {
  if (!user) {
    alert("Please login first.");
    return;
  }

  const confirmDelete = window.confirm(
    "Are you sure you want to delete your review?"
  );

  if (!confirmDelete) return;

  try {
    const token = await user.getIdToken();

    const response = await fetch("/api/reviews", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reviewId }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to delete review.");
    }

    setReviews((prevReviews) =>
      prevReviews.filter((review) => review.id !== reviewId)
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



const handleEditReview = async (review: any) => {
  if (!user) {
    alert("Please login first.");
    return;
  }

  const newComment = window.prompt(
    "Edit your review:",
    review.comment
  );

  if (newComment === null) return;

  if (!newComment.trim()) {
    alert("Review cannot be empty.");
    return;
  }

  try {
    const token = await user.getIdToken();

    const response = await fetch("/api/reviews", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        reviewId: review.id,
        comment: newComment.trim(),
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Failed to update review.");
    }

    setReviews((prevReviews) =>
      prevReviews.map((item) =>
        item.id === review.id
          ? {
              ...item,
              comment: newComment.trim(),
            }
          : item
      )
    );

    alert("Review updated successfully!");
  } catch (error) {
    console.error("Edit review error:", error);

    alert(
      error instanceof Error
        ? error.message
        : "Failed to edit review."
    );
  }
};


  return (
    <div className="max-w-7xl mx-auto p-10">
      <div className="grid md:grid-cols-2 gap-10 items-center">

       <div>
  {/* Main Image */}
  <div className="relative w-full h-[500px]">
    <Image
      src={selectedImage}
      alt={product.name}
      fill
      sizes="(max-width: 768px) 100vw, 50vw"
      className="object-contain rounded-xl border bg-white"
    />
  </div>

  {/* Thumbnails */}
  <div className="flex gap-3 mt-4 overflow-x-auto">

    {(product.images?.length
      ? product.images
      : [product.image]
    ).map((img: string, index: number) => (

      <button
        key={index}
        onClick={() => setSelectedImage(img)}
        className={`relative w-20 h-20 rounded-lg overflow-hidden border-2 flex-shrink-0 ${
          selectedImage === img
            ? "border-pink-600"
            : "border-gray-200"
        }`}
      >
        <Image
          src={img}
          alt={`${product.name} ${index + 1}`}
          fill
          sizes="80px"
          className="object-cover"
        />
      </button>

    ))}

  </div>
</div>

        <div>
          <h1 className="text-4xl font-bold">{product.name}</h1>

          <p className="text-gray-500 mt-2">
            {product.category}
          </p>

          <p className="text-yellow-500 text-xl mt-3">
            {"⭐".repeat(Math.round(averageRating))}
          </p>

          <div className="flex items-center gap-4 mt-4">
           <span className="text-3xl font-bold text-pink-600">
             {formatPrice(product.price, currency)}
           </span>

           <span className="text-gray-400 line-through">
            {formatPrice(product.oldPrice, currency)}
           </span>
          </div>

          <p className="mt-6 text-gray-600">
            {product.description}
          </p>

         {/* Size Selection */}

{hasConfiguredSizes && (
  <div className="mt-8">
    <h3 className="font-semibold text-lg mb-3">
      Select Size
    </h3>

    {availableSizes.length > 0 ? (
      <div className="flex flex-wrap gap-3">
        {availableSizes.map((size: any) => (
          <button
            key={size.name}
            type="button"
            disabled={size.stock <= 0}
            onClick={() => {
              setSelectedSize(size.name);
              setQuantity(1);
            }}
            className={`min-w-14 px-4 py-3 rounded-lg border font-semibold transition ${
              selectedSize === size.name
                ? "bg-pink-600 text-white border-pink-600"
                : size.stock <= 0
                ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed line-through"
                : "bg-white text-gray-800 border-gray-300 hover:border-pink-600"
            }`}
          >
            {size.name}
            {size.stock <= 0 && (
              <span className="block text-xs">Sold Out</span>
            )}
          </button>
        ))}
      </div>
    ) : (
      <p className="text-red-600">
        No valid sizes are currently available.
      </p>
    )}

    {selectedSizeEntry && (
      <p className="text-sm text-gray-600 mt-3">
        Selected size: <strong>{selectedSize}</strong>
        {" · "}
        {selectedSizeStock} available
      </p>
    )}
  </div>
)}

{/* Quantity */}

{!product.affiliateLink && (
  <div className="flex items-center gap-4 mt-8">
    <button
      type="button"
      onClick={() =>
        quantity > 1 && setQuantity(quantity - 1)
      }
      disabled={quantity <= 1}
      className="border p-2 rounded-lg disabled:opacity-40"
    >
      <Minus size={18} />
    </button>

    <span className="text-xl font-bold">
      {quantity}
    </span>

    <button
      type="button"
      onClick={() => setQuantity(quantity + 1)}
      disabled={
        hasConfiguredSizes &&
        (
          !selectedSizeEntry ||
          quantity >= selectedSizeStock
        )
      }
      className="border p-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <Plus size={18} />
    </button>
  </div>
)}
          <div className="flex flex-col gap-4 mt-8">

           {product.affiliateLink ? (
            <a
               href={product.affiliateLink}
               target="_blank"
               rel="noopener noreferrer nofollow"
               className="bg-orange-500 text-white py-3 rounded-lg hover:bg-orange-600 transition text-center font-semibold"
            >
                 🛍️ Buy on AliExpress
            </a>
           ) : (
              <button
  onClick={handleAddToCart}
  disabled={
    hasConfiguredSizes &&
    (!selectedSizeEntry || selectedSizeStock <= 0)
  }
  className="bg-pink-600 text-white py-3 rounded-lg hover:bg-pink-700 disabled:opacity-50 disabled:cursor-not-allowed"
>
  Add {quantity} To Cart
</button>
            )}

            <button
             onClick={() => {
               if (isInWishlist(product.id)) {
                removeFromWishlist(product.id);
                } else {
                addToWishlist(product);
                  }
               }}
              className={`border py-3 rounded-lg ${
                isInWishlist(product.id)
                  ? "bg-red-500 text-white"
                  : "border-pink-600 text-pink-600 hover:bg-pink-600 hover:text-white"
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Heart size={18} />
                {isInWishlist(product.id)
                  ? "Added to Wishlist"
                  : "Add to Wishlist"}
              </div>
            </button>

           {!product.affiliateLink && (
           <button
  onClick={handleBuyNow}
  disabled={
    hasConfiguredSizes &&
    (!selectedSizeEntry || selectedSizeStock <= 0)
  }
  className="bg-black text-white py-3 rounded-lg hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
>
  Buy Now
</button>
           )}
            <button
               onClick={handlePinterestShare}
                className="bg-red-600 text-white py-3 rounded-lg hover:bg-red-700"
            >
                 📌 Share on Pinterest
            </button>
            

             {product.affiliateLink ? (
  <div className="mt-8 space-y-3 border-t pt-6">
   <p className="text-gray-600">
  🛍️ Available through a third-party retailer
</p>

<p className="text-gray-600">
  🔗 Click "Buy on AliExpress" to view the product and complete your purchase.
</p>

<p className="text-gray-600">
  🔒 Purchase is completed on the third-party retailer's checkout.
</p>
 </div>
) : (
  <div className="mt-8 space-y-3 border-t pt-6">

  {hasConfiguredSizes ? (
  !selectedSizeEntry ? (
    <p className="text-yellow-600 font-semibold">
      Please select a size to check availability.
    </p>
  ) : selectedSizeStock === 0 ? (
    <p className="text-red-600 font-semibold">
      ❌ This size is Out of Stock
    </p>
  ) : selectedSizeStock <= 5 ? (
    <p className="text-yellow-600 font-semibold">
      ⚠️ Only {selectedSizeStock} left in size {selectedSize}
    </p>
  ) : (
    <p className="text-green-600 font-semibold">
      ✅ {selectedSizeStock} available in size {selectedSize}
    </p>
  )
) : product.stock === 0 ? (
  <p className="text-red-600 font-semibold">
    ❌ Out of Stock
  </p>
) : product.stock <= 5 ? (
  <p className="text-yellow-600 font-semibold">
    ⚠️ {product.stock} Low Stock
  </p>
) : (
  <p className="text-green-600 font-semibold">
    ✅ {product.stock} In Stock
  </p>
)}

    <p className="text-gray-600">
      🚚 Free Shipping on orders over $50
    </p>

    <p className="text-gray-600">
      🔒 100% Secure Checkout
    </p>

    <p className="text-gray-600">
      ↩️ Easy 3-Day Returns
    </p>

  </div>
)}
               
{/* Review Form */}
<div className="mt-16 border-t pt-10">
  <h2 className="text-3xl font-bold mb-6">
    Write a Review
  </h2>

  <div className="space-y-4">

    <input
      type="text"
      placeholder="Your Name"
      value={reviewName}
      onChange={(e) => setReviewName(e.target.value)}
      className="w-full border p-3 rounded-lg"
    />

    <select
      value={reviewRating}
      onChange={(e) => setReviewRating(Number(e.target.value))}
      className="w-full border p-3 rounded-lg"
    >
      <option value={5}>⭐⭐⭐⭐⭐ (5)</option>
      <option value={4}>⭐⭐⭐⭐ (4)</option>
      <option value={3}>⭐⭐⭐ (3)</option>
      <option value={2}>⭐⭐ (2)</option>
      <option value={1}>⭐ (1)</option>
    </select>

    <textarea
      placeholder="Write your review..."
      value={reviewComment}
      onChange={(e) => setReviewComment(e.target.value)}
      className="w-full border p-3 rounded-lg h-32"
    />

    <button
      onClick={handleSubmitReview}
      className="bg-pink-600 text-white px-6 py-3 rounded-lg hover:bg-pink-700"
    >
      Submit Review
    </button>

  </div>
</div>

{/* Reviews Summary */}
<div className="mt-16 border rounded-2xl p-6 shadow-sm bg-white">

  <div className="flex items-center gap-4">

    <div>
      <h2 className="text-5xl font-bold text-pink-600">
        {averageRating.toFixed(1)}
      </h2>

      <p className="text-yellow-500 text-xl mt-2">
        {"⭐".repeat(Math.round(averageRating))}
      </p>

      <p className="text-gray-500 mt-2">
        Based on {totalReviews} review{totalReviews !== 1 ? "s" : ""}
      </p>
    </div>

    <div className="flex-1 ml-10 space-y-2">

      <div className="flex items-center gap-3">
  <span className="w-20">⭐⭐⭐⭐⭐</span>

  <div className="flex-1 bg-gray-200 rounded-full h-2">
    <div
      className="bg-pink-600 h-2 rounded-full"
      style={{
        width: `${getPercentage(fiveStar)}%`,
      }}
    />
  </div>

  <span className="w-8 text-right">
    {fiveStar}
  </span>
</div>

<div className="flex items-center gap-3">
  <span className="w-20">⭐⭐⭐⭐</span>

  <div className="flex-1 bg-gray-200 rounded-full h-2">
    <div
      className="bg-pink-600 h-2 rounded-full"
      style={{
        width: `${getPercentage(fourStar)}%`,
      }}
    />
  </div>

  <span className="w-8 text-right">
    {fourStar}
  </span>
</div>

<div className="flex items-center gap-3">
  <span className="w-20">⭐⭐⭐</span>

  <div className="flex-1 bg-gray-200 rounded-full h-2">
    <div
      className="bg-pink-600 h-2 rounded-full"
      style={{
        width: `${getPercentage(threeStar)}%`,
      }}
    />
  </div>

  <span className="w-8 text-right">
    {threeStar}
  </span>
</div>

<div className="flex items-center gap-3">
  <span className="w-20">⭐⭐</span>

  <div className="flex-1 bg-gray-200 rounded-full h-2">
    <div
      className="bg-pink-600 h-2 rounded-full"
      style={{
        width: `${getPercentage(twoStar)}%`,
      }}
    />
  </div>

  <span className="w-8 text-right">
    {twoStar}
  </span>
</div>

<div className="flex items-center gap-3">
  <span className="w-20">⭐</span>

  <div className="flex-1 bg-gray-200 rounded-full h-2">
    <div
      className="bg-pink-600 h-2 rounded-full"
      style={{
        width: `${getPercentage(oneStar)}%`,
      }}
    />
  </div>

  <span className="w-8 text-right">
    {oneStar}
  </span>
</div>

    </div>

  </div>

</div>

{/* Reviews List */}
<div className="mt-16">

 <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">

  <h2 className="text-3xl font-bold">
    Customer Reviews
  </h2>

  <div className="flex gap-3">

    <input
      type="text"
      placeholder="Search reviews..."
      value={searchReview}
      onChange={(e) => setSearchReview(e.target.value)}
      className="border rounded-lg px-4 py-2"
    />

    <select
      value={sortOption}
      onChange={(e) => setSortOption(e.target.value)}
      className="border rounded-lg px-4 py-2"
    >
      <option value="Newest">Newest</option>
      <option value="Oldest">Oldest</option>
      <option value="Highest">Highest Rating</option>
      <option value="Lowest">Lowest Rating</option>
    </select>

  </div>

</div>

 {filteredReviews.length > 0 ? (

    <div className="space-y-6">

        {filteredReviews.map((review: any) => (

        <div
          key={review.id}
          className="border rounded-xl p-6 shadow-sm"
        >

          <div className="flex items-center justify-between">

            <div className="flex items-center gap-2">

  <h3 className="font-bold text-lg">
    {review.name}
  </h3>

  {review.verifiedPurchase && (
    <span className="bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full">
      ✅ Verified Purchase
    </span>
  )}

</div>
              
            

            <span className="text-yellow-500">
              {"⭐".repeat(review.rating)}
            </span>

          </div>

          <p className="text-gray-600 mt-3">
            {review.comment}
          </p>
{user && review.isOwner && (
  <div className="flex gap-3 mt-4">

    <button
      onClick={() => handleEditReview(review)}
      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
    >
      ✏️ Edit
    </button>

    <button
      onClick={() => handleDeleteReview(review.id)}
      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
    >
      🗑️ Delete
    </button>

  </div>
)}
        </div>

      ))}

    </div>

  ) : (

    <p className="text-gray-500">
      No reviews yet.
    </p>

  )}

</div>
<div className="mt-16 border-t pt-10">
  <h2 className="text-3xl font-bold mb-6">
    Ask a Question
  </h2>

  <div className="space-y-4">

    <input
      type="text"
      placeholder="Your Name"
      value={questionName}
      onChange={(e) => setQuestionName(e.target.value)}
      className="w-full border p-3 rounded-lg"
    />

    <textarea
      placeholder="Ask your question..."
      value={questionText}
      onChange={(e) => setQuestionText(e.target.value)}
      className="w-full border p-3 rounded-lg h-32"
    />

    <button
      onClick={handleSubmitQuestion}
      className="bg-pink-600 text-white px-6 py-3 rounded-lg hover:bg-pink-700"
    >
      Submit Question
    </button>

  </div>
</div>

<div className="mt-12">
  <h2 className="text-3xl font-bold mb-6">
    Questions & Answers
  </h2>

  {questionsLoading ? (
    <p className="text-gray-500">Loading questions...</p>
  ) : questions.length === 0 ? (
    <p className="text-gray-500">
      No questions yet. Be the first to ask!
    </p>
  ) : (
    <div className="space-y-6">

      {questions.map((question: any) => (

        <div
          key={question.id}
          className="border rounded-xl p-6 shadow-sm"
        >

          <p className="font-semibold">
            ❓ {question.question}
          </p>

          <p className="text-sm text-gray-500 mt-2">
            Asked by {question.name}
          </p>

          {question.answered ? (
            <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="font-semibold text-green-700">
                ✅ Admin Answer
              </p>

              <p className="mt-2">
                {question.answer}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-yellow-600">
              ⏳ Waiting for admin reply
            </p>
          )}

        </div>

      ))}

    </div>
  )}
</div>

{/* Related Products */}
<div className="mt-16">
  <h2 className="text-3xl font-bold mb-8">
    Related Products
  </h2>

  {relatedProducts.length > 0 ? (

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
    {relatedProducts.map((item) => (
      <Link
        key={item.id}
        href={`/product/${item.id}`}
        className="border rounded-xl overflow-hidden shadow hover:shadow-lg transition"
      >
        <div className="relative w-full h-56">
          <Image
            src={item.image}
            alt={item.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover"
         />
           </div>

        <div className="p-4">
          <h3 className="font-bold">{item.name}</h3>

         <p className="text-pink-600 font-bold mt-2">
            {formatPrice(item.price, currency)}
         </p>
        </div>
      </Link>
    ))}
  </div>
   ) : (
    <p className="text-gray-500">
      No related products found.
    </p>
  )}

</div>
<div className="mt-16">
  <h2 className="text-3xl font-bold mb-8">
    Recently Viewed
  </h2>

  {recentlyViewed.length > 0 ? (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">

      {recentlyViewed
        .filter((item: any) => item.id !== product.id)
        .map((item: any) => (

          <Link
            key={item.id}
            href={`/product/${item.id}`}
            className="border rounded-xl overflow-hidden shadow hover:shadow-lg transition"
          >

           <div className="relative w-full h-56">
        <Image
          src={item.image}
          alt={item.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="object-cover"
        />
          </div>

            <div className="p-4">

              <h3 className="font-bold">
                {item.name}
              </h3>

             <p className="text-pink-600 font-bold mt-2">
                {formatPrice(item.price, currency)}
             </p>

            </div>

          </Link>

      ))}

    </div>
  ) : (
    <p className="text-gray-500">
      No recently viewed products.
    </p>
  )}
</div>
  
            </div>

          </div>

        </div>

      </div>
        
    
  );
}