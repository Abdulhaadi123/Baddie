import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Card, KV, PageHead } from "@/components/admin/ui";
import { formatDateTimeLong } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Email" };

/** The text with this site's own links made clickable. Other addresses stay plain text: a customer's message could contain anything. */
function withOwnLinks(text: string, siteUrl: string) {
  const escaped = siteUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped}[^\\s]*)`, "g"));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} className="link" rel="noopener noreferrer">
        {part}
      </a>
    ) : (
      part
    )
  );
}

export default async function EmailPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireStaffPage("outbox:view");
  const { id } = await params;
  const mail = await ctx.db.get("outbox", id);
  if (!mail) notFound();
  return (
    <>
      <PageHead title={mail.subject} crumb={{ href: "/admin/outbox", label: "Email outbox" }} actions={<Badge>{mail.kind}</Badge>} />
      <div style={{ maxWidth: "46rem" }}>
        <Card>
          <KV rows={[["To", mail.to], ["Written", formatDateTimeLong(mail.at)]]} />
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", margin: "1.1rem 0 0", padding: "1rem", background: "var(--adm-soft)", borderRadius: "0.6rem", fontFamily: "inherit", fontSize: "0.9rem", lineHeight: 1.55 }}>
            {withOwnLinks(mail.text, ctx.siteUrl)}
          </pre>
        </Card>
      </div>
    </>
  );
}
