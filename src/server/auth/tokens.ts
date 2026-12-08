import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getAuthSecret } from "../config";

/** A random URL-safe string with `bytes` bytes of entropy (default 256 bits). Session cookies and email links use these. */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");

/** What the database stores in place of a token, so a leaked database cannot be replayed. */
export const sha256Hex = (value: string): string => createHash("sha256").update(value).digest("hex");

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A readable random id with a prefix, e.g. `ord_k3j2h1...`. */
export const newId = (prefix: string): string => `${prefix}_${randomBytes(9).toString("base64url")}`;

/** HMAC-SHA256 of `value` under a purpose-specific key derived from the server secret. */
export function sign(purpose: string, value: string): string {
  const key = createHmac("sha256", getAuthSecret()).update(`purpose:${purpose}`).digest();
  return createHmac("sha256", key).update(value).digest("base64url");
}

export const verifySignature = (purpose: string, value: string, signature: string): boolean => safeEqual(sign(purpose, value), signature);

/** The link token that lets whoever placed an order see it, without an account. Derived from the order id; stores nothing. */
export const orderViewToken = (orderId: string): string => sign("order-view", orderId).slice(0, 27);
export const verifyOrderViewToken = (orderId: string, token: string): boolean => safeEqual(orderViewToken(orderId), token);
