
import type { MetadataRoute } from "next";

const SITE_URL = "https://www.shazify.shop";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/product/",
        "/category/",
        "/blog",
        "/contact",
        "/about",
        "/deals",
        "/categories",
        "/shipping",
      ],
      disallow: [
        "/admin",
        "/account",
        "/api/",
        "/cart",
        "/checkout",
        "/orders",
        "/wishlist",
        "/login",
        "/signup",
        "/success",
        "/cancel",
        "/return-request",
        "/track-order",
      ],
    },

    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
