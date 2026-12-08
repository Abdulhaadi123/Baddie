"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Boxes, CircleHelp, ExternalLink, FileText, ImageIcon, Inbox, Layers, LayoutDashboard, LogOut, Mail, Menu, MessageSquare, Package, Quote, ScrollText, Settings, ShoppingBag, Tags, Ticket, UserCog, Users, X,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, orders: ShoppingBag, customers: Users, coupons: Ticket, products: Package, collections: Layers, categories: Tags, inventory: Boxes, media: ImageIcon,
  messages: MessageSquare, newsletter: Mail, testimonials: Quote, faq: CircleHelp, pages: FileText, settings: Settings, staff: UserCog, audit: ScrollText, outbox: Inbox,
};

export interface ChromeGroup {
  label: string;
  items: { href: string; label: string; icon: string; exact?: boolean; count?: number }[];
}

/**
 * The frame around every admin page: sidebar on wide screens, a slide-in drawer on narrow ones. The drawer's "open"
 * state is remembered together with the page it was opened on, so changing page closes it without any effect code.
 */
export function AdminChrome({ groups, user, signOut, children }: { groups: ChromeGroup[]; user: { name: string; roleLabel: string }; signOut: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const navRef = useRef<HTMLElement>(null);

  // On a short screen the page you are on can sit below the fold of the sidebar; bring it into view (the sidebar
  // only, never the page).
  useEffect(() => {
    const nav = navRef.current;
    const here = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !here) return;
    const box = nav.getBoundingClientRect();
    const item = here.getBoundingClientRect();
    if (item.bottom > box.bottom) nav.scrollTop += item.bottom - box.bottom + 12;
    else if (item.top < box.top) nav.scrollTop -= box.top - item.top + 12;
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="adm-shell">
      <aside className="adm-side" data-open={open} aria-label="Admin navigation">
        <Link href="/admin" className="adm-brand">
          <b>BADDIE</b>
          <span>Admin</span>
        </Link>
        <nav className="adm-nav" ref={navRef}>
          {groups.map((g) => (
            <div key={g.label}>
              <div className="adm-nav-label">{g.label}</div>
              {g.items.map((item) => {
                const Icon = ICONS[item.icon] ?? FileText;
                const current = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link key={item.href} href={item.href} className="adm-nav-link" aria-current={current ? "page" : undefined}>
                    <Icon aria-hidden="true" />
                    {item.label}
                    {!!item.count && (
                      <span className="adm-count" aria-label={`${item.count} waiting`}>
                        {item.count > 99 ? "99+" : item.count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="adm-side-foot">
          <Link href="/admin/account" className="adm-user" title="Your name, password and sessions" style={{ textDecoration: "none" }}>
            <span className="adm-avatar" aria-hidden="true">{initials}</span>
            <div style={{ minWidth: 0 }}>
              <div className="adm-user-name">{user.name}</div>
              <div className="adm-user-role">{user.roleLabel} · Account</div>
            </div>
          </Link>
          <div className="row" style={{ gap: "0.4rem" }}>
            <Link href="/" target="_blank" rel="noopener" className="adm-btn" data-size="sm" title="Open the shop in a new tab">
              <ExternalLink aria-hidden="true" /> View shop
            </Link>
            {signOut}
          </div>
        </div>
      </aside>
      <div className="adm-scrim" data-open={open} onClick={() => setOpenOn(null)} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <div className="adm-top">
          <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpenOn(open ? null : pathname)}>
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
          <b style={{ fontFamily: "var(--font-display)", letterSpacing: "0.02em" }}>BADDIE</b>
          <span style={{ fontSize: "0.68rem", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--adm-accent)" }}>Admin</span>
        </div>
        <main id="main" tabIndex={-1} className="adm-main" style={{ outline: "none" }}>
          <div className="adm-content">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function SignOutButton({ action }: { action: () => Promise<void> }) {
  return (
    <form action={action}>
      <button type="submit" className="adm-btn" data-size="sm" title="Sign out of the admin panel">
        <LogOut aria-hidden="true" /> Sign out
      </button>
    </form>
  );
}
