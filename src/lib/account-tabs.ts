/** The tabs of the account page. A plain module (not a client file) so server pages can validate `?tab=` against it. */
export const TAB_IDS = ["overview", "orders", "addresses", "wishlist", "details"] as const;
export type TabId = (typeof TAB_IDS)[number];
export const isTab = (v: string | null | undefined): v is TabId => TAB_IDS.some((t) => t === v);
