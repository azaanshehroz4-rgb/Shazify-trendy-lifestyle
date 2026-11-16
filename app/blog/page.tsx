
import type { Metadata } from "next";
import Link from "next/link";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import BlogArticles from "./BlogArticles";


export const metadata: Metadata = {
  title: "Blog | Lifestyle Ideas, Fashion & Home Inspiration",
  description:
    "Explore Shazify's blog for lifestyle inspiration, fashion ideas, beauty tips, home decor inspiration and helpful shopping guides.",
  alternates: {
    canonical: "/blog",
  },
  openGraph: {
    title: "Shazify Blog | Trendy Lifestyle Inspiration",
    description:
      "Discover helpful lifestyle ideas, fashion inspiration, beauty tips and home decor guides.",
    url: "/blog",
    type: "website",
  },
};

const categories = [
  {
    number: "01",
    title: "Home & Living",
    description:
      "Discover home decor inspiration, kitchen ideas and smart ways to organize your space.",
    icon: "🏡",
  },
  {
    number: "02",
    title: "Fashion & Style",
    description:
      "Explore style inspiration, outfit ideas and the latest fashion trends.",
    icon: "👗",
  },
  {
    number: "03",
    title: "Beauty & Care",
    description:
      "Find beauty inspiration, skincare tips and everyday self-care ideas.",
    icon: "✨",
  },
  {
    number: "04",
    title: "Shopping Guides",
    description:
      "Explore helpful product guides, buying tips and ideas for smarter shopping.",
    icon: "🛍️",
  },
];

export default function BlogPage() {
  return (
    <>
      <Navbar />

      <main className="flex-1 bg-white">
        {/* Blog Hero */}
        <section className="bg-gradient-to-br from-pink-50 via-white to-pink-100">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 text-center">
            <span className="inline-block bg-pink-100 text-pink-700 px-5 py-2 rounded-full text-sm font-semibold mb-6">
              THE SHAZIFY BLOG
            </span>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 leading-tight">
              Ideas to Inspire
              <span className="block text-pink-600 mt-2">
                Your Everyday Life
              </span>
            </h1>

            <p className="max-w-2xl mx-auto mt-7 text-gray-600 text-base sm:text-lg leading-8">
              Discover fresh inspiration for your home, fashion, beauty and
              lifestyle. Explore helpful ideas and guides to make everyday
              living more stylish.
            </p>

            <div className="mt-9">
              <a
                href="#blog-categories"
                className="inline-block bg-pink-600 hover:bg-pink-700 text-white font-semibold px-8 py-3.5 rounded-xl transition shadow-md"
              >
                Explore Topics
              </a>
            </div>
          </div>
        </section>

        {/* Blog Categories */}
        <section
          id="blog-categories"
          className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20"
        >
          <div className="text-center mb-12">
            <p className="text-pink-600 font-bold uppercase tracking-widest text-sm">
              Explore the Blog
            </p>

            <h2 className="text-3xl sm:text-4xl font-extrabold text-gray-900 mt-3">
              Find Your Inspiration
            </h2>

            <p className="text-gray-600 mt-4 max-w-xl mx-auto">
              Browse topics that bring fresh ideas and inspiration to your
              everyday lifestyle.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {categories.map((category) => (
              <article
                key={category.number}
                className="group border border-pink-100 bg-white rounded-2xl p-7 hover:shadow-xl hover:border-pink-300 transition duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="text-4xl">{category.icon}</span>

                  <span className="text-sm font-bold text-pink-300">
                    {category.number}
                  </span>
                </div>

                <h3 className="text-xl font-bold text-gray-900 mt-7 group-hover:text-pink-600 transition">
                  {category.title}
                </h3>

                <p className="text-gray-600 text-sm leading-7 mt-3">
                  {category.description}
                </p>
              </article>
            ))}
          </div>
        </section>

       {/* Latest Articles */}
<section className="py-16 px-6">
  <div className="max-w-7xl mx-auto">
    <BlogArticles />
  </div>
</section>
      </main>

      <Footer />
    </>
  );
}
