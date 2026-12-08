import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ORDER_STATUSES, paymentLabel, type OrderStatus, type PaymentStatus } from "@/lib/commerce/orders";

/** Plain presentational pieces for the admin screens. No state, so they work in server and client components alike. */

export type Tone = "ok" | "warn" | "bad" | "info" | "neutral";

export function PageHead({ title, sub, crumb, actions }: { title: ReactNode; sub?: ReactNode; crumb?: { href: string; label: string }; actions?: ReactNode }) {
  return (
    <header className="adm-head">
      <div>
        {crumb && (
          <Link href={crumb.href} className="adm-crumb">
            <ChevronLeft size={14} aria-hidden="true" /> {crumb.label}
          </Link>
        )}
        <h1 className="adm-title">{title}</h1>
        {sub && <p className="adm-sub">{sub}</p>}
      </div>
      {actions && <div className="row adm-noprint">{actions}</div>}
    </header>
  );
}

export function Card({ title, actions, children, flush, className, id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string; id?: string }) {
  return (
    <section className={cn("adm-card", className)} id={id}>
      {(title || actions) && (
        <div className="adm-card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {flush ? children : <div className="adm-card-body">{children}</div>}
    </section>
  );
}

export function Stat({ label, value, note, href, tone }: { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: Tone }) {
  const inner = (
    <>
      <div className="adm-stat-label">{label}</div>
      <div className="adm-stat-value" style={tone === "bad" ? { color: "var(--adm-bad)" } : undefined}>
        {value}
      </div>
      {note && <div className="adm-stat-note">{note}</div>}
    </>
  );
  return href ? (
    <Link href={href} className="adm-card adm-stat" style={{ display: "block", textDecoration: "none" }}>
      {inner}
    </Link>
  ) : (
    <div className="adm-card adm-stat">{inner}</div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="adm-badge" data-tone={tone === "neutral" ? undefined : tone}>
      {children}
    </span>
  );
}

export function Notice({ tone, children }: { tone?: "ok" | "warn" | "bad"; children: ReactNode }) {
  return (
    <div className="adm-notice" data-tone={tone} role={tone === "bad" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="adm-empty">
      <p style={{ fontWeight: 650, color: "var(--adm-text)" }}>{title}</p>
      {children && <div style={{ marginTop: "0.3rem" }}>{children}</div>}
    </div>
  );
}

/** Previous / next with a "Showing 1–25 of 140" line. `href(page)` builds the link, keeping the current filters. */
export function Pager({ page, perPage, total, href }: { page: number; perPage: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total <= perPage) return total ? <div className="adm-pager"><span>{total} {total === 1 ? "result" : "results"}</span></div> : null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <nav className="adm-pager" aria-label="Pages">
      <span>
        Showing {from}–{to} of {total}
      </span>
      <span className="row">
        {page > 1 ? (
          <Link href={href(page - 1)} className="adm-btn" data-size="sm" rel="prev">
            Previous
          </Link>
        ) : (
          <span className="adm-btn" data-size="sm" aria-disabled="true">Previous</span>
        )}
        <span>
          Page {page} of {pages}
        </span>
        {page < pages ? (
          <Link href={href(page + 1)} className="adm-btn" data-size="sm" rel="next">
            Next
          </Link>
        ) : (
          <span className="adm-btn" data-size="sm" aria-disabled="true">Next</span>
        )}
      </span>
    </nav>
  );
}

/** A row of filter links where exactly one is current. */
export function Seg({ items, label }: { items: { label: string; href: string; active: boolean; count?: number }[]; label: string }) {
  return (
    <nav className="adm-seg" aria-label={label}>
      {items.map((i) => (
        <Link key={i.label} href={i.href} aria-current={i.active ? "true" : undefined}>
          {i.label}
          {i.count !== undefined && <small>{i.count}</small>}
        </Link>
      ))}
    </nav>
  );
}

export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="adm-kv">
      {rows.map(([k, v], i) => (
        <div key={i} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---- status vocabulary -------------------------------------------------------------------------------------------- */

const ORDER_TONE: Record<OrderStatus, Tone> = {
  pending: "warn",
  confirmed: "info",
  packed: "info",
  shipped: "info",
  "out-for-delivery": "info",
  delivered: "ok",
  cancelled: "bad",
};
const PAYMENT_TONE: Record<PaymentStatus, Tone> = { unpaid: "neutral", paid: "ok", refunded: "bad" };

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONE[status]}>{status === "cancelled" ? "Cancelled" : ORDER_STATUSES.find((s) => s.id === status)?.label ?? status}</Badge>;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  // an order saved under an older set of statuses still gets a readable, neutral-to-warning badge instead of a blank one
  return <Badge tone={PAYMENT_TONE[status] ?? "warn"}>{paymentLabel(status)}</Badge>;
}

/** Search params as the pages receive them. */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? "" : v ?? "");
export const pageNumber = (v: string | string[] | undefined): number => Math.max(1, Math.min(10_000, Math.floor(Number(one(v))) || 1));

/** Builds `/admin/things?status=x&page=2` from the filters that are set. */
export function withParams(base: string, params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && String(v) !== "" && !(k === "page" && Number(v) === 1)) q.set(k, String(v));
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}
