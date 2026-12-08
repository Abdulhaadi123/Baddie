import "server-only";
import { storeDay } from "@/lib/format";
import type { OrderRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { loadSettings } from "../catalog";
import { setupChecklist, type SetupItem } from "./settings";

/** The numbers on the admin home screen. Everything is worked out from the orders and products on every visit: no caches to go stale. */

export interface DayPoint {
  day: string;
  label: string;
  orders: number;
  revenue: number;
}

export interface Dashboard {
  today: { orders: number; revenue: number };
  week: { orders: number; revenue: number };
  month: { orders: number; revenue: number };
  /** orders that still need the shop to do something */
  toProcess: number;
  awaitingTransfer: number;
  lowStock: { productId: string; name: string; size: string | null; stock: number }[];
  outOfStock: number;
  newMessages: number;
  subscribers: number;
  customers: { total: number; joinedThisMonth: number };
  daily: DayPoint[];
  top: { productId: string; name: string; units: number; revenue: number }[];
  recent: OrderRecord[];
  setup: SetupItem[];
}

const DAY_MS = 86_400_000;

export async function loadDashboard(db: Reader, now: Date): Promise<Dashboard> {
  const [orders, products, settings, messages, subscribers, customers, setup] = await Promise.all([
    db.find("orders", { sort: { by: "createdAt", dir: "desc" } }),
    db.find("products", { where: { status: "active" } }),
    loadSettings(db),
    db.count("messages", { status: "new" }),
    db.find("subscribers"),
    db.find("customers"),
    setupChecklist(db),
  ]);

  const counted = orders.filter((o) => o.status !== "cancelled");
  const sum = (rows: OrderRecord[]) => ({ orders: rows.length, revenue: rows.reduce((n, o) => n + o.total, 0) });
  const since = (days: number) => counted.filter((o) => now.getTime() - new Date(o.createdAt).getTime() < days * DAY_MS);
  const todayKey = storeDay(now);

  const daily: DayPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * DAY_MS);
    const key = storeDay(d);
    const rows = counted.filter((o) => storeDay(o.createdAt) === key);
    daily.push({ day: key, label: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" }).format(d), ...sum(rows) });
  }

  const sold = new Map<string, { name: string; units: number; revenue: number }>();
  for (const o of since(30)) for (const item of o.items) {
    const row = sold.get(item.productId) ?? { name: item.name, units: 0, revenue: 0 };
    row.units += item.quantity;
    row.revenue += item.unitPrice * item.quantity;
    sold.set(item.productId, row);
  }

  const lowStock: Dashboard["lowStock"] = [];
  let outOfStock = 0;
  for (const p of products) {
    const slots = p.variants.length ? p.variants.map((v) => ({ size: v.label, stock: v.stock ?? 0 })) : [{ size: null as string | null, stock: p.stock }];
    for (const s of slots) {
      if (s.stock <= 0) outOfStock += 1;
      if (s.stock <= settings.lowStockThreshold) lowStock.push({ productId: p.id, name: p.name, size: s.size, stock: s.stock });
    }
  }
  lowStock.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));

  return {
    today: sum(counted.filter((o) => storeDay(o.createdAt) === todayKey)),
    week: sum(since(7)),
    month: sum(since(30)),
    toProcess: orders.filter((o) => o.status === "pending" || o.status === "confirmed").length,
    awaitingTransfer: orders.filter((o) => o.paymentStatus === "awaiting-transfer" && o.status !== "cancelled").length,
    lowStock: lowStock.slice(0, 8),
    outOfStock,
    newMessages: messages,
    subscribers: subscribers.filter((s) => !s.unsubscribedAt).length,
    customers: { total: customers.length, joinedThisMonth: customers.filter((c) => now.getTime() - new Date(c.createdAt).getTime() < 30 * DAY_MS).length },
    daily,
    top: [...sold.entries()].map(([productId, v]) => ({ productId, ...v })).sort((a, b) => b.units - a.units || b.revenue - a.revenue).slice(0, 5),
    recent: orders.slice(0, 6),
    setup,
  };
}
