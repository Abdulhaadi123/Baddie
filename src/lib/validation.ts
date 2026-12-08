/** Small, dependency-free checks for the forms. They catch typos; a server still has to validate for real. */

/** Where to go after logging in. Only paths on this site are accepted, so a crafted link cannot send people elsewhere. */
export function safeNext(value: string | null | undefined, fallback = "/account"): string {
  if (!value || value.length > 500 || !value.startsWith("/") || value.startsWith("//")) return fallback;
  // Browsers drop tabs and line breaks from addresses and read a backslash as a slash, so "/<tab>/evil.test" and
  // "/\\evil.test" both mean another site. Refuse backslashes and control characters anywhere.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Digits only, with a leading +92 or 92 turned into 0 so 0300 1234567 and +92 300 1234567 compare equal. */
export function normalizePhone(v: string): string {
  const d = v.replace(/[^\d+]/g, "");
  if (d.startsWith("+92")) return `0${d.slice(3)}`;
  if (d.startsWith("0092")) return `0${d.slice(4)}`;
  if (d.startsWith("92") && d.length >= 12) return `0${d.slice(2)}`;
  return d;
}

/** A Pakistani mobile (03xx xxxxxxx) or a landline with its area code (0xx xxxxxxx), 10 to 11 digits. */
export const isPhone = (v: string) => /^0\d{9,10}$/.test(normalizePhone(v));
