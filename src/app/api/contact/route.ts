import { NextResponse } from "next/server";
import { CONTACT_TOPICS, validateContact, type ContactInput } from "@/lib/contact";

/**
 * Contact form endpoint.
 *
 * DEMO: this validates the message and answers `delivered: false`. It does not send, store or log anything, so no
 * visitor data leaves the request. To go live, replace the marked line with a real delivery: an email service
 * (Resend, Postmark, SMTP) or a row in a `messages` table (Supabase / MongoDB). See docs/ARCHITECTURE.md.
 */
export async function POST(request: Request) {
  let body: Partial<ContactInput> & { website?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "That request could not be read." }, { status: 400 });
  }

  // honeypot: a person never fills this in, so pretend it worked and drop it
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true, delivered: false });

  const input: ContactInput = {
    name: String(body.name ?? ""),
    email: String(body.email ?? ""),
    phone: String(body.phone ?? ""),
    topic: String(body.topic ?? ""),
    order: String(body.order ?? ""),
    message: String(body.message ?? ""),
  };
  const errors = validateContact(input);
  if (!CONTACT_TOPICS.some((t) => t.id === input.topic)) errors.topic = "Choose what your message is about.";
  if (Object.keys(errors).length) return NextResponse.json({ ok: false, errors }, { status: 422 });

  // TODO(backend): deliver `input` here (email service or database). Nothing is sent in the demo.
  return NextResponse.json({ ok: true, delivered: false });
}
