import type { Metadata } from "next";
import Image from "next/image";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, Pager, PageHead, pageNumber, withParams, type SearchParams } from "@/components/admin/ui";
import { formatDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { listMedia, mediaUsage } from "@/server/services/admin/media";
import { Uploader } from "./Uploader";
import { deleteMediaAction } from "./actions";

export const metadata: Metadata = { title: "Pictures" };
const PER_PAGE = 24;

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default async function MediaPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("products:write");
  const page = pageNumber((await searchParams).page);
  const { rows, total } = await listMedia(ctx.db, { page, perPage: PER_PAGE });
  const usage = await Promise.all(rows.map((m) => mediaUsage(ctx.db, m)));

  return (
    <>
      <PageHead title="Pictures" sub="Every picture the shop uses, for products and for the photographs around the site. Pick them again from a product’s picture field or from Settings, Site photos. PNG, JPEG, WebP or GIF, up to 5 MB each." actions={<Uploader />} />
      <Card flush>
        {rows.length === 0 ? (
          <Empty title="No pictures yet">Upload your first product photo with the button above.</Empty>
        ) : (
          <ul className="adm-media-grid">
            {rows.map((m, i) => (
              <li key={m.id} className="adm-media-tile">
                <Image src={m.url} alt={m.alt || m.filename} width={240} height={240} sizes="240px" className="adm-media-thumb" />
                <div className="stack" style={{ "--gap": "0.3rem", padding: "0.7rem" } as React.CSSProperties}>
                  <div style={{ fontWeight: 650, overflowWrap: "anywhere" }}>{m.filename}</div>
                  <div className="muted" style={{ fontSize: "0.76rem" }}>
                    {m.width} × {m.height} · {kb(m.size)} · {formatDate(m.createdAt)}
                  </div>
                  <div className="mono muted" style={{ overflowWrap: "anywhere" }}>{m.url}</div>
                  {usage[i].length > 0 ? (
                    <div><Badge tone="info">Used by {usage[i].slice(0, 2).join(", ")}{usage[i].length > 2 ? ` +${usage[i].length - 2}` : ""}</Badge></div>
                  ) : (
                    <ActionButton action={deleteMediaAction} fields={{ id: m.id }} variant="danger" confirm="Delete this picture?">
                      Delete
                    </ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} perPage={PER_PAGE} total={total} href={(n) => withParams("/admin/media", { page: n })} />
      </Card>
    </>
  );
}
