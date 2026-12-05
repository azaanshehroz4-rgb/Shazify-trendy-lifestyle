
"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useRouter } from "next/navigation";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AdminSidebar from "../../components/AdminSidebar";
import { upload } from "@imagekit/javascript";

const categories = [
  "Home & Living",
  "Fashion & Style",
  "Beauty & Care",
  "Shopping Guides",
];

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  status: string;
  featuredImage?: string;
  contentImage?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  createdAt: string | null;
  publishedAt?: string | null;
};

export default function AdminBlogPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const ADMIN_EMAIL = "shazifyofficial@gmail.com";

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [category, setCategory] = useState("Home & Living");
  const [featuredImage, setFeaturedImage] = useState("");
  const [contentImage, setContentImage] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.push("/login?redirect=/admin/blog");
      return;
    }

  if (user.email !== ADMIN_EMAIL || !user.emailVerified) {
  router.push("/");
}
  }, [user, loading, router]);

  const loadPosts = async () => {
   if (!user || user.email !== ADMIN_EMAIL || !user.emailVerified) return;

    try {
      setPostsLoading(true);

      const token = await user.getIdToken();

      const response = await fetch("/api/admin/blog", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load blog posts.");
      }

      setPosts(data.posts || []);
    } catch (error) {
      console.error("Blog loading error:", error);
      setMessage("Blog posts could not be loaded.");
    } finally {
      setPostsLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && user?.email === ADMIN_EMAIL && user.emailVerified) {
  loadPosts();
}
  }, [user, loading]);

  const generateSlug = (value: string) => {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  };
  
const handleEditPost = (post: BlogPost) => {
  setEditingPostId(post.id);

  setTitle(post.title || "");
  setSlug(post.slug || "");
  setExcerpt(post.excerpt || "");
  setCategory(post.category || "Home & Living");
  setFeaturedImage(post.featuredImage || "");
  setContentImage(post.contentImage || "");
  setContent(post.content || "");setTags(
  Array.isArray(post.tags) ? post.tags.join(", ") : "");
  setSeoTitle(post.seoTitle || "");
  setSeoDescription(post.seoDescription || "");
  setStatus(post.status || "draft");

  setMessage("Editing blog post: " + post.title);

  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
};

const handleTogglePublish = async (post: BlogPost) => {
 if (!user || user.email !== ADMIN_EMAIL || !user.emailVerified) return;
  if (saving || uploadingImage) return;

  setMessage("");

  try {
    setSaving(true);

    const token = await user.getIdToken();

    const newStatus =
      post.status === "published" ? "draft" : "published";

    const response = await fetch("/api/admin/blog", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        postId: post.id,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        content: post.content,
        category: post.category,
        featuredImage: post.featuredImage || "",
        contentImage: post.contentImage || "",
        tags: post.tags || [],
        seoTitle: post.seoTitle || "",
        seoDescription: post.seoDescription || "",
        status: newStatus,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Post status could not be updated.");
    }

    setMessage(
      newStatus === "published"
        ? "Blog post published successfully!"
        : "Blog post unpublished successfully!"
    );

    await loadPosts();
  } catch (error) {
    console.error("Blog status update error:", error);

    setMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setSaving(false);
  }
};
const handleDeletePost = async (post: BlogPost) => {
 if (!user || user.email !== ADMIN_EMAIL || !user.emailVerified) return;
  if (saving || uploadingImage) return;

  const confirmed = window.confirm(
    `Are you sure you want to delete "${post.title}"?`
  );

  if (!confirmed) return;

  setMessage("");

  try {
    setSaving(true);

    const token = await user.getIdToken();

    const response = await fetch("/api/admin/blog", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        postId: post.id,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Blog post could not be deleted.");
    }

    if (editingPostId === post.id) {
      setEditingPostId(null);
      setTitle("");
      setSlug("");
      setExcerpt("");
      setCategory("Home & Living");
      setFeaturedImage("");
      setContentImage("");
      setContent("");
      setTags("");
      setSeoTitle("");
      setSeoDescription("");
      setStatus("draft");
    }

    setMessage("Blog post deleted successfully!");

    await loadPosts();
  } catch (error) {
    console.error("Blog delete error:", error);

    setMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setSaving(false);
  }
};
  
const handleBlogImageUpload = async (
  file: File,
  imageType: "featured" | "content"
) => {
  if (!user || user.email !== ADMIN_EMAIL || !user.emailVerified) {
    setMessage("Unauthorized admin access.");
    return;
  }

  if (!file.type.startsWith("image/")) {
    setMessage("Please select a valid image file.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    setMessage("Image size must be less than 5 MB.");
    return;
  }

  try {
    setUploadingImage(true);
    setMessage("");

    const token = await user.getIdToken();

    const authResponse = await fetch(
      "/api/admin/blog/imagekit-auth",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!authResponse.ok) {
      throw new Error("Image upload authorization failed.");
    }

    const authData = await authResponse.json();

    const result = await upload({
      file,
      fileName: `${Date.now()}-${file.name}`,
      folder: "/shazify/blog",
      publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,
      token: authData.token,
      expire: authData.expire,
      signature: authData.signature,
    });

    if (
      typeof result.url !== "string" ||
      !/^https:\/\/ik\.imagekit\.io\/[A-Za-z0-9_-]+\/.+/.test(result.url)
    ) {
      throw new Error("ImageKit returned an invalid image URL.");
    }

    if (imageType === "featured") {
      setFeaturedImage(result.url);
      setMessage("Featured image uploaded successfully!");
    } else {
      setContentImage(result.url);
      setMessage("Content image uploaded successfully!");
    }
  } catch (error) {
    console.error("Blog image upload error:", error);

    setMessage(
      error instanceof Error
        ? error.message
        : "Blog image upload failed."
    );
  } finally {
    setUploadingImage(false);
  }
};


 
const handleCreatePost = async (
  event: React.FormEvent<HTMLFormElement>
) => {
  event.preventDefault();

if (!user || user.email !== ADMIN_EMAIL || !user.emailVerified) return;
  if (saving || uploadingImage) return;

  setMessage("");

  try {
    setSaving(true);

    const token = await user.getIdToken();
    const isEditing = Boolean(editingPostId);

    const response = await fetch("/api/admin/blog", {
      method: isEditing ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...(isEditing ? { postId: editingPostId } : {}),
        title,
        slug,
        excerpt,
        category,
        featuredImage,
        contentImage,
        content,
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        seoTitle,
        seoDescription,
        status,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error ||
          (isEditing
            ? "Blog post could not be updated."
            : "Blog post could not be created.")
      );
    }

    setMessage(
      isEditing
        ? "Blog post updated successfully!"
        : "Blog post created successfully!"
    );

    setEditingPostId(null);

    setTitle("");
    setSlug("");
    setExcerpt("");
    setCategory("Home & Living");
    setFeaturedImage("");
    setContentImage("");
    setContent("");
    setTags("");
    setSeoTitle("");
    setSeoDescription("");
    setStatus("draft");

    await loadPosts();
  } catch (error) {
    console.error("Blog save error:", error);

    setMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setSaving(false);
  }
};


 if (loading || !user || user.email !== ADMIN_EMAIL || !user.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-pink-600 font-semibold">
          Checking admin access...
        </p>
      </div>
    );
  }

  return (
    <>
      <Navbar />

      <main className="max-w-7xl mx-auto px-5 py-10">
        <div className="flex flex-col lg:flex-row gap-8">

          <AdminSidebar />

          <div className="flex-1 min-w-0">

            <div className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-bold text-pink-600">
                Blog Manager
              </h1>

              <p className="text-gray-500 mt-2">
                Create and manage Shazify blog articles.
              </p>
            </div>

            {message && (
              <div className="mb-6 p-4 rounded-xl bg-pink-50 text-pink-700">
                {message}
              </div>
            )}

            <section className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 mb-10">

             <h2 className="text-2xl font-bold text-gray-800 mb-6">
             {editingPostId ? "Update Blog Article" : "Create New Article"}
            </h2>

              <form onSubmit={handleCreatePost} className="space-y-5">

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Article Title
                  </label>

                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);

                      if (!slug) {
                        setSlug(generateSlug(e.target.value));
                      }
                    }}
                    placeholder="Enter article title"
                    className="w-full border rounded-xl px-4 py-3"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    URL Slug
                  </label>

                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={slug}
                    onChange={(e) => setSlug(generateSlug(e.target.value))}
                    placeholder="example-blog-article"
                    className="w-full border rounded-xl px-4 py-3"
                  />

                  <p className="text-xs text-gray-500 mt-2">
                    Article URL: /blog/{slug || "your-article-slug"}
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Short Description
                  </label>

                  <textarea
                    required
                    maxLength={300}
                    rows={3}
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Write a short article description..."
                    className="w-full border rounded-xl px-4 py-3"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Category
                  </label>

                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full border rounded-xl px-4 py-3"
                  >
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

              
<div>
  <label className="block font-semibold text-gray-700 mb-2">
    Featured Image
  </label>

  <input
    type="file"
    accept="image/*"
    disabled={uploadingImage}
    onChange={(e) => {
      const file = e.target.files?.[0];

      if (file) {
        handleBlogImageUpload(file, "featured");
      }

      e.target.value = "";
    }}
    className="w-full border rounded-xl px-4 py-3"
  />

  <p className="text-xs text-gray-500 mt-2">
    Select an image up to 5 MB. It will be uploaded securely to Shazify ImageKit.
  </p>

  {uploadingImage && (
    <p className="text-sm text-pink-600 font-semibold mt-3">
      Uploading image...
    </p>
  )}

  {featuredImage && (
    <div className="mt-4">
      <img
        src={featuredImage}
        alt="Blog featured image preview"
        className="w-full max-w-md h-56 object-cover rounded-xl border"
      />

      <button
        type="button"
        onClick={() => setFeaturedImage("")}
        disabled={uploadingImage}
        className="mt-3 text-sm text-red-600 font-semibold"
      >
        Remove Image
      </button>
    </div>
  )}
</div>


                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Article Content
                  </label>

                  <textarea
                    required
                    maxLength={50000}
                    rows={12}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write your complete blog article here..."
                    className="w-full border rounded-xl px-4 py-3"
                  />
                </div>

<div>
  <label className="block font-semibold text-gray-700 mb-2">
    Content Image
  </label>

  <input
    type="file"
    accept="image/*"
    disabled={uploadingImage}
    onChange={(e) => {
      const file = e.target.files?.[0];

      if (file) {
        handleBlogImageUpload(file, "content");
      }

      e.target.value = "";
    }}
    className="w-full border rounded-xl px-4 py-3"
  />

  <p className="text-xs text-gray-500 mt-2">
    Select an image up to 5 MB. This image will appear after the long article description.
  </p>

  {uploadingImage && (
    <p className="text-sm text-pink-600 font-semibold mt-3">
      Uploading image...
    </p>
  )}

  {contentImage && (
    <div className="mt-4">
      <img
        src={contentImage}
        alt="Blog content image preview"
        className="w-full max-w-md h-56 object-cover rounded-xl border"
      />

      <button
        type="button"
        onClick={() => setContentImage("")}
        disabled={uploadingImage}
        className="mt-3 text-sm text-red-600 font-semibold"
      >
        Remove Content Image
      </button>
    </div>
  )}
</div>


                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Tags
                  </label>

                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="home decor, lifestyle, shopping"
                    className="w-full border rounded-xl px-4 py-3"
                  />

                  <p className="text-xs text-gray-500 mt-2">
                    Separate tags with commas.
                  </p>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    SEO Title
                  </label>

                  <input
                    type="text"
                    maxLength={120}
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    placeholder="SEO optimized title"
                    className="w-full border rounded-xl px-4 py-3"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    SEO Description
                  </label>

                  <textarea
                    rows={3}
                    maxLength={300}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    placeholder="SEO meta description"
                    className="w-full border rounded-xl px-4 py-3"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-2">
                    Article Status
                  </label>

                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full border rounded-xl px-4 py-3"
                  >
                    <option value="draft">Save as Draft</option>
                    <option value="published">Publish Article</option>
                  </select>
                </div>

              <div className="flex flex-col sm:flex-row gap-3">
  <button
    type="submit"
    disabled={saving || uploadingImage}
    className="flex-1 bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white font-bold py-4 rounded-xl transition"
  >
    {saving
      ? "Saving Article..."
      : editingPostId
        ? "Update Blog Article"
        : "Save Blog Article"}
  </button>

  {editingPostId && (
    <button
      type="button"
      disabled={saving}
      onClick={() => {
        setEditingPostId(null);
        setTitle("");
        setSlug("");
        setExcerpt("");
        setCategory("Home & Living");
        setFeaturedImage("");
        setContentImage("");
        setContent("");
        setTags("");
        setSeoTitle("");
        setSeoDescription("");
        setStatus("draft");
        setMessage("Editing cancelled.");
      }}
      className="px-6 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition"
    >
      Cancel Edit
    </button>
  )}
</div>

              </form>
            </section>

            <section className="bg-white rounded-2xl shadow-lg p-6 sm:p-8">

              <h2 className="text-2xl font-bold text-gray-800 mb-6">
                Existing Articles
              </h2>

              {postsLoading ? (
                <p className="text-gray-500">Loading articles...</p>
              ) : posts.length === 0 ? (
                <p className="text-gray-500">
                  No blog articles found yet.
                </p>
              ) : (
                <div className="space-y-4">

                 {posts.map((post) => (
  <div
    key={post.id}
    className="border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
  >
    <div className="flex-1 min-w-0">
      <h3 className="font-bold text-gray-800">
        {post.title}
      </h3>

      <p className="text-sm text-gray-500 mt-1 break-all">
        {post.category} · /blog/{post.slug}
      </p>

      <span
        className={`inline-block mt-2 text-sm font-bold px-4 py-2 rounded-full ${
          post.status === "published"
            ? "bg-green-100 text-green-700"
            : "bg-yellow-100 text-yellow-700"
        }`}
      >
        {post.status}
      </span>
    </div>

  <div className="flex flex-wrap gap-2">
  <button
    type="button"
    onClick={() => handleEditPost(post)}
    disabled={saving || uploadingImage}
    className="px-4 py-2 rounded-lg bg-blue-100 text-blue-700 font-semibold hover:bg-blue-200 disabled:opacity-50"
  >
    Edit
  </button>

  <button
    type="button"
    onClick={() => handleTogglePublish(post)}
    disabled={saving || uploadingImage}
    className="px-4 py-2 rounded-lg bg-green-100 text-green-700 font-semibold hover:bg-green-200 disabled:opacity-50"
  >
    {post.status === "published" ? "Unpublish" : "Publish"}
  </button>

  <button
    type="button"
    onClick={() => handleDeletePost(post)}
    disabled={saving || uploadingImage}
    className="px-4 py-2 rounded-lg bg-red-100 text-red-700 font-semibold hover:bg-red-200 disabled:opacity-50"
  >
    Delete
  </button>
</div>
  </div>
))}

                </div>
              )}

            </section>

          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
