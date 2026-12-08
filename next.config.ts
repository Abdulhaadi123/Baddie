import type { NextConfig } from "next";

/**
 * Conservative security headers. No Content-Security-Policy on purpose: the app relies on a small inline boot script and
 * Next's own inline runtime, and a hand-rolled CSP would be easy to get subtly wrong. Add one with nonces when you
 * connect a payment provider.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // The site uses no camera, microphone or location.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const longCache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];

/**
 * The admin panel is personal, live and never meant to be framed, indexed or kept in a shared cache. (The shopper pages
 * that show one person's data, such as the account and order tracking, are rendered per request, which Next sends as
 * `private, no-store`, and robots.txt keeps them out of search engines.)
 */
const privateHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Referrer-Policy", value: "same-origin" },
];

/**
 * The Cloudinary account that pictures are stored in (STORAGE_DRIVER=cloudinary): CLOUDINARY_CLOUD_NAME, or the last part
 * of CLOUDINARY_URL. Next only optimises pictures from addresses listed here, so this has to be known when the site is
 * BUILT: set the CLOUDINARY_* values before `npm run build`, not only when the server starts. The same rule lives in
 * src/server/storage/cloudinary.ts (this file runs before the app's code can load); a test checks the two agree.
 */
function cloudinaryCloud(): string | null {
  const url = process.env.CLOUDINARY_URL?.trim();
  const fromUrl = url ? /^cloudinary:\/\/[^:@\s/]+:[^@\s/]+@([^\s/?#]+)/.exec(url)?.[1] : "";
  const name = process.env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl || "";
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(name) ? name : null;
}

const cloud = cloudinaryCloud();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  images: {
    // Responsive AVIF/WebP instead of shipping the original JPGs to every phone.
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 85],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600, 1920],
    imageSizes: [64, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    // Pictures uploaded to Cloudinary are shown from its CDN: this account's pictures only, and no query strings.
    remotePatterns: cloud ? [{ protocol: "https", hostname: "res.cloudinary.com", port: "", pathname: `/${cloud}/image/upload/**`, search: "" }] : [],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/admin", headers: privateHeaders },
      // Photos and product renders keep their filenames, so revalidate in the background instead of marking them immutable.
      { source: "/images/:path*", headers: longCache },
      { source: "/products/:path*", headers: longCache },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
