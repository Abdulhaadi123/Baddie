import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/figtree/wght.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import { getSiteUrl } from "@/lib/site";
import { getSettings } from "@/server/web/catalog";

/**
 * Every page reads the database (the 404 page and the page titles too), so none of them is prerendered at build time. That keeps
 * the build independent of the database, and no page ever shows what the shop held on the day it was built.
 */
export const dynamic = "force-dynamic";

/** The name, tagline and description come from Settings (admin panel), so renaming the brand needs no code change. */
export async function generateMetadata(): Promise<Metadata> {
  const { name, tagline, description } = await getSettings();
  const title = `${name} — ${tagline.replace(/\.$/, "")}`;
  return {
    metadataBase: new URL(getSiteUrl()),
    title: { default: title, template: `%s · ${name}` },
    description,
    applicationName: name,
    keywords: ["extrait de parfum", "roll-on perfume", "luxury fragrance", name, "perfume Pakistan"],
    openGraph: { type: "website", siteName: name, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export const viewport: Viewport = {
  themeColor: "#f8f5ef",
  width: "device-width",
  initialScale: 1,
};

/**
 * Runs before first paint. It
 *  - flags that JS is available (so reveal-on-scroll content can start hidden),
 *  - decides whether the intro loader plays (first visit of the session on the home page only, never for
 *    reduced-motion visitors),
 *  - installs a fail-safe so content can never stay hidden if the app fails to boot.
 */
const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;d.classList.add('js');var r=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;var s=false;try{s=sessionStorage.getItem('bd-intro')==='1'}catch(e){}if(r)d.classList.add('reduced');d.setAttribute('data-intro',(r||s||location.pathname!=='/'||/[?&]gfx=/.test(location.search))?'skip':'play');setTimeout(function(){if(!window.__bdReady)d.classList.add('reveal-failsafe')},6500)}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        {/* without JavaScript the intro loader could never lift, so never show it */}
        <noscript>
          <style>{".intro-loader{display:none!important}"}</style>
        </noscript>
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
