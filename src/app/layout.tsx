import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/figtree/wght.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import { BRAND } from "@/data/brand";
import { getSiteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "BADDIE — Wear the warning",
    template: "%s · BADDIE",
  },
  description: BRAND.description,
  applicationName: "BADDIE",
  keywords: ["extrait de parfum", "roll-on perfume", "luxury fragrance", "BADDIE", "Red Flag", "perfume Pakistan"],
  openGraph: {
    type: "website",
    siteName: "BADDIE",
    title: "BADDIE — Wear the warning",
    description: BRAND.description,
  },
  twitter: {
    card: "summary_large_image",
    title: "BADDIE — Wear the warning",
    description: BRAND.description,
  },
};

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
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
        <div className="grain" aria-hidden="true" />
      </body>
    </html>
  );
}
