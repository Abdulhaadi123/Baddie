import { isEmail, isPhone } from "./validation";

export const CONTACT_TOPICS = [
  { id: "order", label: "An order or delivery" },
  { id: "returns", label: "A return or refund" },
  { id: "product", label: "A fragrance question" },
  { id: "business", label: "Press, wholesale or collaboration" },
  { id: "other", label: "Something else" },
] as const;

export interface ContactInput {
  name: string;
  email: string;
  phone: string;
  topic: string;
  order: string;
  message: string;
}

/** Shared by the form (for instant feedback) and the API route (the check that counts). */
export function validateContact(v: ContactInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.name.trim().length < 2) e.name = "Enter your name.";
  if (!isEmail(v.email)) e.email = "Enter a valid email, like you@example.com.";
  if (v.phone.trim() && !isPhone(v.phone)) e.phone = "Enter a phone number like 0300 1234567, or leave it empty.";
  if (v.order.trim() && !/^(bd)?[-\s#]*\d{4,}$/i.test(v.order.trim())) e.order = "Order numbers look like BD-10241.";
  if (v.message.trim().length < 10) e.message = "Tell us a little more, at least a sentence.";
  else if (v.message.length > 2000) e.message = "Please keep it under 2,000 characters.";
  return e;
}
