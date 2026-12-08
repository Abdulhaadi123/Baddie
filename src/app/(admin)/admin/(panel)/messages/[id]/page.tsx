import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail } from "lucide-react";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, KV, PageHead, type Tone } from "@/components/admin/ui";
import { formatDateTimeLong } from "@/lib/format";
import type { MessageStatus } from "@/server/db/schema";
import { requireStaffPage } from "@/server/auth/dal";
import { MESSAGE_STATUSES } from "@/server/services/admin/inbox";
import { deleteMessageAction, messageNoteAction, messageStatusAction } from "../actions";
import { NoteForm } from "./MessageForms";

export const metadata: Metadata = { title: "Message" };
const TONE: Record<MessageStatus, Tone> = { new: "warn", read: "neutral", replied: "ok", archived: "neutral" };

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireStaffPage("messages:manage");
  const { id } = await params;
  const m = await ctx.db.get("messages", id);
  if (!m) notFound();
  const order = m.orderRef ? await ctx.db.findOne("orders", { number: m.orderRef.trim().toUpperCase() }) : null;
  const subject = encodeURIComponent(`Re: ${m.topic || "your message"} (BADDIE)`);
  const next = MESSAGE_STATUSES.filter((s) => s.id !== m.status);

  return (
    <>
      <PageHead title={`Message from ${m.name}`} crumb={{ href: "/admin/messages", label: "Messages" }} sub={formatDateTimeLong(m.at)} actions={<Badge tone={TONE[m.status]}>{MESSAGE_STATUSES.find((s) => s.id === m.status)?.label}</Badge>} />
      <div className="adm-grid" data-split="main">
        <div className="stack">
          <Card title={m.topic || "Message"}>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.65 }}>{m.message}</p>
          </Card>
          <Card title="Private note">
            <NoteForm action={messageNoteAction} id={m.id} note={m.note} />
          </Card>
        </div>
        <div className="stack">
          <Card title="Sender">
            <KV
              rows={[
                ["Name", m.name],
                ["Email", <a key="e" href={`mailto:${m.email}?subject=${subject}`}>{m.email}</a>],
                ["Phone", m.phone ? <a key="p" href={`tel:${m.phone.replace(/[^\d+]/g, "")}`}>{m.phone}</a> : "–"],
                ["Order", m.orderRef ? order ? <Link key="o" href={`/admin/orders/${order.id}`}>{order.number}</Link> : `${m.orderRef} (not found)` : "–"],
              ]}
            />
            <div style={{ marginTop: "1rem" }}>
              <a href={`mailto:${m.email}?subject=${subject}`} className="adm-btn" data-variant="primary">
                <Mail size={16} aria-hidden="true" /> Reply by email
              </a>
              <p className="adm-hint">Opens your email program. Then mark it as replied.</p>
            </div>
          </Card>
          <Card title="Mark as">
            <div className="row" style={{ flexWrap: "wrap" }}>
              {next.map((s) => (
                <ActionButton key={s.id} action={messageStatusAction} fields={{ id: m.id, status: s.id }} size="md">
                  {s.label}
                </ActionButton>
              ))}
            </div>
          </Card>
          <Card title="Delete">
            <ActionButton action={deleteMessageAction} fields={{ id: m.id }} variant="danger" size="md" confirm="Delete this message for good?">
              Delete message
            </ActionButton>
          </Card>
        </div>
      </div>
    </>
  );
}
