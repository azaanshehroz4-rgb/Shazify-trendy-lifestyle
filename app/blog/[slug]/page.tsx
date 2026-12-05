import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { adminDb } from "../../lib/firebaseAdmin";

type BlogArticle = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  status: string;
  featuredImage?: string;
   contentImage?: string;
  seoTitle?: string;
  seoDescription?: string;
};

async function getPublishedArticle(
  slug: string
): Promise<BlogArticle | null> {
  try {
    const snapshot = await adminDb
      .collection("blogPosts")
      .where("slug", "==", slug)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return null;
    }

    const article = snapshot.docs[0].data() as BlogArticle;

    if (article.status !== "published") {
      return null;
    }

    return article;
  } catch (error) {
    console.error("Blog article loading error:", error);
    return null;
  }
}

type PageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;

  const article = await getPublishedArticle(slug);

  if (!article) {
    return {
      title: "Article Not Found | Shazify",
    };
  }

  return {
    title: article.seoTitle || article.title,
    description: article.seoDescription || article.excerpt,
    alternates: {
      canonical: `/blog/${article.slug}`,
    },
    openGraph: {
      title: article.seoTitle || article.title,
      description: article.seoDescription || article.excerpt,
      type: "article",
      images: article.featuredImage
        ? [article.featuredImage]
        : [],
    },
  };
}

export default async function BlogArticlePage({
  params,
}: PageProps) {
  const { slug } = await params;

  const article = await getPublishedArticle(slug);

  if (!article) {
    notFound();
  }
  const articleSchema = {
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  headline: article.title,
  description: article.seoDescription || article.excerpt,
  image: article.featuredImage
    ? [article.featuredImage]
    : undefined,
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": `https://www.shazify.shop/blog/${article.slug}`,
  },
  author: {
    "@type": "Organization",
    name: "Shazify",
  },
  publisher: {
    "@type": "Organization",
    name: "Shazify",
    logo: {
      "@type": "ImageObject",
      url: "https://www.shazify.shop/icon.png",
    },
  },
};

 return (
  <>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(articleSchema).replace(/</g, "\\u003c"),
      }}
    />

    <Navbar />

      <main className="min-h-screen bg-white">
        <article className="max-w-4xl mx-auto px-5 sm:px-8 py-12 sm:py-16">

          <Link
            href="/blog"
            className="inline-flex items-center text-pink-600 font-semibold hover:text-pink-700 mb-8"
          >
            ← Back to Blog
          </Link>

          <div className="mb-6">
            <span className="inline-block bg-pink-100 text-pink-700 text-sm font-semibold px-4 py-2 rounded-full">
              {article.category}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 leading-tight mb-6">
            {article.title}
          </h1>

          <p className="text-lg text-gray-600 leading-relaxed mb-8">
            {article.excerpt}
          </p>

          {article.featuredImage && (
            <div className="mb-10">
             <img
  src={article.featuredImage}
  alt={article.title}
  className="w-full h-auto max-h-[650px] object-contain rounded-2xl"
/>
            </div>
          )}

                   <div className="text-gray-700 text-base sm:text-lg leading-8 whitespace-pre-wrap break-words">
            {article.content}
          </div>

          {article.contentImage && (
            <div className="mt-10 mb-10">
              <img
                src={article.contentImage}
                alt={`${article.title} - additional image`}
                className="w-full h-auto max-h-[650px] object-contain rounded-2xl"
                loading="lazy"
              />
            </div>
          )}

          <div className="border-t border-gray-200 mt-12 pt-8">
            <Link
              href="/blog"
              className="inline-block bg-pink-600 hover:bg-pink-700 text-white font-bold px-6 py-3 rounded-xl transition"
            >
              Explore More Articles
            </Link>
          </div>

        </article>
      </main>

      <Footer />
    </>
  );
}