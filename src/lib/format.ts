/** PKR is the only currency in the store. */
export function formatPKR(amount: number): string {
  return `Rs ${Math.round(amount).toLocaleString("en-PK")}`;
}

/**
 * Dates are always shown in the shop's own time zone, so the server and the browser agree (no mismatch while the page
 * hydrates) and a person in another country sees the same time the shop does.
 */
export const STORE_TIMEZONE = "Asia/Karachi";

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: STORE_TIMEZONE });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: STORE_TIMEZONE });
}

/** "12 Dec 2026, 18:04" with the year, for records people may look at months later (audit log, order pages). */
export function formatDateTimeLong(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: STORE_TIMEZONE });
}

/** The calendar day (YYYY-MM-DD) a moment falls on in the shop's time zone. Used to group sales by day. */
export function storeDay(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: STORE_TIMEZONE });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
