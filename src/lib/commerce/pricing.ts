import { COUPONS, type Coupon } from "@/data/coupons";
import { DELIVERY_OPTIONS, EXPRESS_CITIES, type DeliveryId } from "@/data/store";
import { unitPrice, type ProductSummary } from "@/data/catalog";

export const MAX_QTY = 10;

export interface LineInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface PricedLine {
  key: string;
  product: ProductSummary;
  variantId?: string;
  variantLabel?: string;
  /** millilitres of the chosen size */
  ml?: number;
  /** what one unit costs now */
  unit: number;
  /** the price before any sale, for strike-through */
  compareAt?: number;
  quantity: number;
  total: number;
  /** units available after this browser's own orders */
  available: number;
}

export const lineKey = (productId: string, variantId?: string) => (variantId ? `${productId}:${variantId}` : productId);

/** Units sold from the sample stock in this browser, by product id. */
export type SoldMap = Record<string, number>;

export const unitsLeft = (product: Pick<ProductSummary, "id" | "stock">, sold: SoldMap = {}) =>
  Math.max(0, product.stock - (sold[product.id] ?? 0));

export function priceLine(product: ProductSummary, variantId: string | undefined, quantity: number, sold: SoldMap = {}): PricedLine {
  const option = product.variants?.options.find((o) => o.id === variantId);
  const delta = option?.priceDelta ?? 0;
  const unit = unitPrice(product, delta);
  const base = unitsLeft(product, sold);
  const available = option?.stock !== undefined ? Math.min(option.stock, base) : base;
  return {
    key: lineKey(product.id, variantId),
    product,
    variantId,
    variantLabel: option ? option.label : undefined,
    ml: option?.ml,
    unit,
    compareAt: product.salePrice ? product.price + delta : undefined,
    quantity,
    total: unit * quantity,
    available,
  };
}

export type CouponResult =
  | { ok: true; coupon: Coupon; discount: number; freeShipping: boolean }
  | { ok: false; reason: string };

export function evaluateCoupon(code: string, lines: PricedLine[], coupons: Coupon[] = COUPONS): CouponResult {
  const coupon = coupons.find((c) => c.code.toLowerCase() === code.trim().toLowerCase());
  if (!coupon) return { ok: false, reason: "That code is not valid." };
  if (!coupon.active) return { ok: false, reason: "That code has ended." };
  const subtotal = lines.reduce((n, l) => n + l.total, 0);
  if (subtotal < coupon.minSubtotal) {
    return { ok: false, reason: `Add Rs ${(coupon.minSubtotal - subtotal).toLocaleString("en-PK")} more to use ${coupon.code}.` };
  }
  if (coupon.type === "free-shipping") return { ok: true, coupon, discount: 0, freeShipping: true };
  let discount = coupon.type === "percent" ? Math.round((subtotal * coupon.value) / 100) : Math.min(coupon.value, subtotal);
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return { ok: true, coupon, discount, freeShipping: false };
}

export interface Totals {
  lines: PricedLine[];
  itemCount: number;
  subtotal: number;
  /** money saved by sale prices (already reflected in subtotal) */
  saleSavings: number;
  couponDiscount: number;
  couponError?: string;
  coupon?: Coupon;
  shipping: number;
  shippingLabel: string;
  expressAvailable: boolean;
  total: number;
  freeShippingRemaining: number;
}

export function computeTotals(
  lines: PricedLine[],
  opts: { couponCode?: string | null; coupons?: Coupon[]; delivery?: DeliveryId; city?: string } = {}
): Totals {
  const subtotal = lines.reduce((n, l) => n + l.total, 0);
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const saleSavings = lines.reduce((n, l) => n + (l.compareAt ? (l.compareAt - l.unit) * l.quantity : 0), 0);

  let couponDiscount = 0;
  let couponError: string | undefined;
  let coupon: Coupon | undefined;
  let freeShippingCoupon = false;
  if (opts.couponCode && lines.length) {
    const res = evaluateCoupon(opts.couponCode, lines, opts.coupons);
    if (res.ok) {
      coupon = res.coupon;
      couponDiscount = res.discount;
      freeShippingCoupon = res.freeShipping;
    } else couponError = res.reason;
  }

  const expressAvailable = !opts.city || EXPRESS_CITIES.includes(opts.city);
  const deliveryId: DeliveryId = opts.delivery === "express" && expressAvailable ? "express" : "standard";
  const option = DELIVERY_OPTIONS.find((o) => o.id === deliveryId) ?? DELIVERY_OPTIONS[0];
  const afterDiscount = Math.max(0, subtotal - couponDiscount);

  let shipping = option.fee;
  let shippingLabel = option.label;
  if (!lines.length) {
    shipping = 0;
  } else if (deliveryId === "standard" && (freeShippingCoupon || (option.freeOver !== undefined && afterDiscount >= option.freeOver))) {
    shipping = 0;
    shippingLabel = "Free standard delivery";
  }

  const standard = DELIVERY_OPTIONS[0];
  const freeShippingRemaining = Math.max(0, (standard.freeOver ?? 0) - afterDiscount);
  return {
    lines,
    itemCount,
    subtotal,
    saleSavings,
    couponDiscount,
    couponError,
    coupon,
    shipping,
    shippingLabel,
    expressAvailable,
    total: afterDiscount + shipping,
    freeShippingRemaining,
  };
}
