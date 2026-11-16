
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  featuredImage?: string;
  publishedAt?: string | null;
};

export default function BlogArticles() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPosts() {
      try {
        const response = await fetch("/api/blog");

        if (!response.ok) {
          throw new Error("Unable to load blog articles.");
        }

        const data = await response.json();

        if (!data.success) {
          throw new Error("Unable to load blog articles.");
        }

        if (active) {
          setPosts(data.posts || []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPosts();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="py-16 text-center text-gray-500">
        Loading articles...
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-16 text-center text-red-600">
        {error}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="py-16 text-center">
        <h2 className="text-2xl font-bold text-gray-800">
          Fresh Inspiration Is Coming
        </h2>
        <p className="mt-3 text-gray-500">
          We are preparing helpful ideas and inspiration for you.
        </p>
      </div>
    );
  }

  return (
    <section className="py-12">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
        {posts.map((post) => (
          <article
            key={post.id}
            className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm hover:shadow-md transition"
          >
            {post.featuredImage && (
              <Link href={`/blog/${post.slug}`}>
                <img
                  src={post.featuredImage}
                  alt={post.title}
                  className="h-56 w-full object-cover"
                />
              </Link>
            )}

            <div className="p-6">
              <p className="text-sm font-semibold text-pink-600">
                {post.category}
              </p>

              <h3 className="mt-2 text-xl font-bold text-gray-900">
                {post.title}
              </h3>

              <p className="mt-3 text-sm leading-6 text-gray-600">
                {post.excerpt}
              </p>

              <Link
                href={`/blog/${post.slug}`}
                className="mt-5 inline-block font-semibold text-pink-600 hover:text-pink-700"
              >
                Read More →
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
