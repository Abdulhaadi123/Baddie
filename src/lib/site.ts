/**
 * The canonical origin of the site (no trailing slash). Used for `metadataBase`,
 * the sitemap, robots.txt and Open Graph URLs.
 *
 * Preference order:
 *  1. NEXT_PUBLIC_SITE_URL — set this to your custom domain once you have one.
 *  2. Vercel preview deployments — each preview points at its own URL.
 *  3. Vercel production — the project's production domain (a Vercel system variable,
 *     so it works with zero configuration on the default *.vercel.app domain).
 *  4. Local development.
 */
function withProtocol(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** `/media/x.jpg` becomes `https://site/media/x.jpg`; a full URL (a CDN) is left alone. */
export function absoluteUrl(base: string, src: string): string {
  return /^https?:\/\//i.test(src) ? src : `${base}${src.startsWith("/") ? "" : "/"}${src}`;
}

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit && explicit.trim()) return withProtocol(explicit);

  const deployment = process.env.VERCEL_URL;
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;

  if (process.env.VERCEL_ENV === "preview" && deployment) return withProtocol(deployment);
  if (production) return withProtocol(production);
  if (deployment) return withProtocol(deployment);

  return `http://localhost:${process.env.PORT || 3000}`;
}
