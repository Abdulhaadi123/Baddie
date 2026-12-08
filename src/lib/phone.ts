/**
 * Turns the way people write a WhatsApp number (0300 1234567, +92 300 1234567, 92-300-1234567) into the form wa.me
 * wants: digits only, country code first, no plus sign. A Pakistani number written with its leading 0 gets 92.
 * Anything that does not end up as 8 to 15 digits is returned as typed, so the settings check can say what is wrong.
 */
export function normalizeWhatsapp(input: string): string {
  const raw = input.trim();
  if (!raw) return "";
  const digits = raw.replace(/[\s\-().+]/g, "");
  if (!/^\d+$/.test(digits)) return raw;
  if (/^0\d{10}$/.test(digits)) return `92${digits.slice(1)}`;
  if (/^00\d{8,15}$/.test(digits)) return digits.slice(2);
  return digits;
}
