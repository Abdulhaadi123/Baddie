import type { ProductSummary, VariantOption } from "@/data/catalog/types";
import { DEFAULT_SETTINGS, deliveryOptions, expressAvailableIn, type DeliveryId, type StoreSettings } from "@/lib/store-settings";
import { couponEffect, type PublicCoupon } from "./coupons";

/**
 * Bag arithmetic, shared by the browser (to show totals) and the server (to price a real order). It is pure: give it
 * products, a coupon and the shop's delivery settings and it returns numbers. The server never trusts the browser's
 * totals; it runs this again on the stored prices when an order is placed.
 */
export const MAX_QTY = 10;

/** The part of a product that pricing needs. A storefront `ProductSummary` fits, and so does a stored record once adapted. */
export interface Priceable {
  id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  stock: number;
  variants?: { options: VariantOption[] };
}

export interface LineInput {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface PricedLine<P extends Priceable = ProductSummary> {
  key: string;
  product: P;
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
  /** units on the shelf */
  available: number;
}

export const lineKey = (productId: string, variantId?: string) => (variantId ? `${productId}:${variantId}` : productId);

export function priceLine<P extends Priceable>(product: P, variantId: string | undefined, quantity: number): PricedLine<P> {
  const option = product.variants?.options.find((o) => o.id === variantId);
  const delta = option?.priceDelta ?? 0;
  const sale = product.salePrice && product.salePrice < product.price ? product.salePrice : undefined;
  const unit = (sale ?? product.price) + delta;
  return {
    key: lineKey(product.id, variantId),
    product,
    variantId,
    variantLabel: option ? option.label : undefined,
    ml: option?.ml,
    unit,
    compareAt: sale ? product.price + delta : undefined,
    quantity,
    total: unit * quantity,
    available: option ? Math.max(0, option.stock ?? 0) : Math.max(0, product.stock),
  };
}

export type PricingSettings = Pick<StoreSettings, "delivery" | "freeShippingThreshold" | "expressCities">;

export interface Totals<P extends Priceable = ProductSummary> {
  lines: PricedLine<P>[];
  itemCount: number;
  subtotal: number;
  /** money saved by sale prices (already reflected in subtotal) */
  saleSavings: number;
  couponDiscount: number;
  couponError?: string;
  coupon?: PublicCoupon;
  shipping: number;
  shippingLabel: string;
  deliveryId: DeliveryId;
  expressAvailable: boolean;
  total: number;
  freeShippingRemaining: number;
}

export function computeTotals<P extends Priceable>(
  lines: PricedLine<P>[],
  opts: { coupon?: PublicCoupon | null; settings: PricingSettings; delivery?: DeliveryId; city?: string }
): Totals<P> {
  const subtotal = lines.reduce((n, l) => n + l.total, 0);
  const itemCount = lines.reduce((n, l) => n + l.quantity, 0);
  const saleSavings = lines.reduce((n, l) => n + (l.compareAt ? (l.compareAt - l.unit) * l.quantity : 0), 0);

  let couponDiscount = 0;
  let couponError: string | undefined;
  let coupon: PublicCoupon | undefined;
  let freeShippingCoupon = false;
  if (opts.coupon && lines.length) {
    const effect = couponEffect(opts.coupon, subtotal);
    if (effect.ok) {
      coupon = opts.coupon;
      couponDiscount = effect.discount;
      freeShippingCoupon = effect.freeShipping;
    } else couponError = effect.reason;
  }

  const options = deliveryOptions(opts.settings);
  const standard = options.find((o) => o.id === "standard") ?? options[0] ?? DEFAULT_SETTINGS.delivery[0];
  const expressOption = options.find((o) => o.id === "express");
  const expressAvailable = !!expressOption && expressAvailableIn(opts.settings, opts.city);
  const option = opts.delivery === "express" && expressOption && expressAvailable ? expressOption : standard;
  const afterDiscount = Math.max(0, subtotal - couponDiscount);

  let shipping = option.fee;
  let shippingLabel = option.label;
  if (!lines.length) {
    shipping = 0;
  } else if (option.id === "standard" && (freeShippingCoupon || (option.freeOver !== undefined && afterDiscount >= option.freeOver))) {
    shipping = 0;
    shippingLabel = "Free standard delivery";
  }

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
    deliveryId: option.id,
    expressAvailable,
    total: afterDiscount + shipping,
    freeShippingRemaining: Math.max(0, (standard.freeOver ?? 0) - afterDiscount),
  };
}
