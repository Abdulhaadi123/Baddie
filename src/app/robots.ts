import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cart", "/checkout", "/account", "/order-confirmation", "/track-order", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/wishlist", "/qa", "/api/", "/admin", "/media-private/"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
