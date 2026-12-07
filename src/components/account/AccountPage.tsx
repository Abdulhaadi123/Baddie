"use client";

import { useEffect, useMemo, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Heart, LayoutGrid, LogOut, MapPin, Package, UserRound } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { OrderThumbs } from "./AccountOrders";
import { StatusPill } from "@/components/orders/OrderParts";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { useHydrated } from "@/hooks/useHydrated";
import { cn } from "@/lib/cn";
import { ordersForAccount } from "@/lib/commerce/orders";
import { useLiveProducts } from "@/lib/commerce/live";
import { formatDate, formatPKR, plural } from "@/lib/format";
import { useAccountStore, useProfile, type Profile } from "@/store/useAccountStore";
import { useOrdersStore } from "@/store/useOrdersStore";
import { useWishlistStore } from "@/store/useShopperStore";
import { useUIStore } from "@/store/useUIStore";
import { DetailsTab } from "./AccountDetails";
import { AddressesTab } from "./AccountAddresses";
import { OrdersTab } from "./AccountOrders";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "orders", label: "Orders", icon: Package },
  { id: "addresses", label: "Addresses", icon: MapPin },
  { id: "wishlist", label: "Wishlist", icon: Heart },
  { id: "details", label: "Details and security", icon: UserRound },
] as const satisfies readonly { id: string; label: string; icon: ComponentType<{ className?: string }> }[];
type TabId = (typeof TABS)[number]["id"];
const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

function Tile({ href, icon: Icon, value, label }: { href: string; icon: ComponentType<{ className?: string }>; value: string | number; label: string }) {
  return (
    <Link href={href} replace scroll={false} className="card group flex flex-col items-start gap-3 p-4 transition-shadow hover:shadow-lift sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fg/[0.06] transition-colors group-hover:bg-fg group-hover:text-bg sm:h-12 sm:w-12">
        <Icon className="h-[1.1rem] w-[1.1rem] sm:h-5 sm:w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="tnum block font-display text-[1.6rem] font-extrabold leading-none">{value}</span>
        <span className="micro mt-1.5 block leading-snug">{label}</span>
      </span>
    </Link>
  );
}

function Overview({ profile, orders }: { profile: Profile; orders: ReturnType<typeof ordersForAccount> }) {
  const wishCount = useWishlistStore((s) => s.ids.length);
  const latest = orders[0];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Tile href="/account?tab=orders" icon={Package} value={orders.length} label={orders.length === 1 ? "Order" : "Orders"} />
        <Tile href="/account?tab=wishlist" icon={Heart} value={wishCount} label="Saved fragrances" />
        <Tile href="/account?tab=addresses" icon={MapPin} value={profile.addresses.length} label={profile.addresses.length === 1 ? "Saved address" : "Saved addresses"} />
      </div>

      {latest ? (
        <section className="card p-5 sm:p-8" aria-labelledby="latest-h">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-muted">Latest order</p>
              <h3 id="latest-h" className="tnum display-sm mt-1.5">
                {latest.number}
              </h3>
              <p className="micro mt-1.5">
                Placed {formatDate(latest.createdAt)} · {formatPKR(latest.total)}
              </p>
            </div>
            <StatusPill status={latest.status} />
          </div>
          <div className="mt-6">
            <OrderThumbs order={latest} max={5} />
          </div>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <TLink href={`/track-order?order=${encodeURIComponent(latest.number)}`} className="btn btn-solid btn-sm">
              Track order
            </TLink>
            <Link href="/account?tab=orders" replace scroll={false} className="btn btn-ghost btn-sm">
              All orders
            </Link>
          </div>
        </section>
      ) : (
        <EmptyState icon={<Package strokeWidth={1.4} />} title="No orders yet" text="Your first BADDIE order will show up here with live tracking.">
          <TLink href="/shop" className="btn btn-solid btn-lg">
            Shop all fragrances
          </TLink>
        </EmptyState>
      )}

      <section className="card p-5 sm:p-8" aria-labelledby="quick-h">
        <h3 id="quick-h" className="font-display text-[1.2rem] font-bold">
          Quick links
        </h3>
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {[
            { href: "/shop?list=new", label: "New arrivals" },
            { href: "/shop?list=best", label: "Best sellers" },
            { href: "/unbox", label: "Unbox a fragrance in 3D" },
            { href: "/track-order", label: "Track another order" },
          ].map((l) => (
            <li key={l.href}>
              <TLink href={l.href} className="group flex items-center justify-between rounded-2xl bg-fg/[0.04] px-5 py-4 font-display text-[0.95rem] font-bold transition-colors hover:bg-fg hover:text-bg">
                {l.label}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </TLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function WishlistTab() {
  const ids = useWishlistStore((s) => s.ids);
  const products = useLiveProducts(ids);
  if (products.length === 0) {
    return (
      <EmptyState icon={<Heart strokeWidth={1.4} />} title="Nothing saved yet" text="Tap the heart on any fragrance and it waits for you here.">
        <TLink href="/shop" className="btn btn-solid btn-lg">
          Shop all fragrances
        </TLink>
      </EmptyState>
    );
  }
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <p className="micro">{plural(products.length, "fragrance")} saved</p>
        <TLink href="/wishlist" className="btn btn-ghost btn-sm">
          Open full wishlist <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </TLink>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 xl:grid-cols-3">
        {products.slice(0, 6).map((p, i) => (
          <li key={p.id}>
            <ProductCard product={p} index={i} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The signed-in area: a sidebar of sections on wide screens, a row of pills on phones, and one section at a time. */
export function AccountPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const profile = useProfile();
  const logout = useAccountStore((s) => s.logout);
  const pushToast = useUIStore((s) => s.pushToast);
  const allOrders = useOrdersStore((s) => s.orders);
  const orders = useMemo(() => (profile ? ordersForAccount(allOrders, profile.email) : []), [allOrders, profile]);
  const tabParam = params.get("tab");
  const tab: TabId = isTab(tabParam) ? tabParam : "overview";

  // nobody signed in: send them to log in, and bring them back here afterwards
  useEffect(() => {
    if (hydrated && !profile) router.replace(`/login?next=${encodeURIComponent(`${pathname}${tabParam ? `?tab=${tabParam}` : ""}`)}`);
  }, [hydrated, profile, router, pathname, tabParam]);

  if (!hydrated || !profile) {
    return (
      <>
        <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Account" }]} eyebrow="Your account" title={<>My <em>account</em></>} />
        <div className="page-container py-10" aria-busy={!hydrated}>
          {hydrated ? (
            <EmptyState icon={<UserRound strokeWidth={1.4} />} title="Please log in" text="Log in to see your orders, addresses and wishlist.">
              <TLink href="/login?next=/account" className="btn btn-solid btn-lg">
                Log in
              </TLink>
              <TLink href="/register" className="btn btn-ghost btn-lg">
                Create an account
              </TLink>
            </EmptyState>
          ) : (
            <div className="h-80 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          )}
        </div>
      </>
    );
  }

  const first = profile.name.trim().split(/\s+/)[0];
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <>
      <PageIntro
        compact
        crumbs={[{ label: "Home", href: "/" }, { label: "Account", href: tab === "overview" ? undefined : "/account" }, ...(tab === "overview" ? [] : [{ label: current.label }])]}
        eyebrow={`Member since ${formatDate(profile.createdAt)}`}
        title={
          <>
            Hi, <em>{first}</em>
          </>
        }
      />
      <div className="page-container grid grid-cols-[minmax(0,1fr)] items-start gap-6 pb-16 pt-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 lg:pb-24">
        <aside className="lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]">
          <div className="card hidden p-3 lg:block">
            <div className="flex items-center gap-3.5 p-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-fg font-display text-[0.95rem] font-extrabold text-bg" aria-hidden="true">
                {initials(profile.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display font-bold">{profile.name}</span>
                <span className="micro block truncate">{profile.email}</span>
              </span>
            </div>
            <nav aria-label="Account sections" className="mt-1 grid gap-1">
              {TABS.map((t) => (
                <Link
                  key={t.id}
                  href={`/account?tab=${t.id}`}
                  replace
                  scroll={false}
                  aria-current={tab === t.id ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 font-display text-[0.95rem] font-bold transition-colors", tab === t.id ? "bg-fg text-bg" : "hover:bg-fg/[0.06]")}
                >
                  <t.icon className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                  {t.label}
                  {t.id === "orders" && orders.length > 0 && <span className={cn("tnum ml-auto rounded-full px-2 text-[0.75rem]", tab === t.id ? "bg-white/20" : "bg-fg/[0.08]")}>{orders.length}</span>}
                </Link>
              ))}
            </nav>
            <button
              type="button"
              onClick={() => {
                logout();
                pushToast("You are logged out", { tone: "info" });
                router.replace("/");
              }}
              className="mt-2 flex w-full items-center gap-3 rounded-2xl px-4 py-3 font-display text-[0.95rem] font-bold text-muted transition-colors hover:bg-fg/[0.06] hover:text-fg"
            >
              <LogOut className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" /> Log out
            </button>
          </div>
          <nav aria-label="Account sections" className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] pb-1 lg:hidden">
            {TABS.map((t) => (
              <Link key={t.id} href={`/account?tab=${t.id}`} replace scroll={false} aria-current={tab === t.id ? "page" : undefined} data-active={tab === t.id} className="chip shrink-0">
                <t.icon className="h-4 w-4" aria-hidden="true" /> {t.label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="min-w-0" id="account-panel">
          <h2 className="sr-only">{current.label}</h2>
          {tab === "overview" && <Overview profile={profile} orders={orders} />}
          {tab === "orders" && <OrdersTab orders={orders} />}
          {tab === "addresses" && <AddressesTab profile={profile} />}
          {tab === "wishlist" && <WishlistTab />}
          {tab === "details" && <DetailsTab profile={profile} />}
        </div>
      </div>
    </>
  );
}
