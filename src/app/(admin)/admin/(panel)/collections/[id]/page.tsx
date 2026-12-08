import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Card, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { deleteCollectionAction, saveCollectionAction } from "../actions";
import { CollectionForm } from "../CollectionForm";

export const metadata: Metadata = { title: "Edit collection" };

export default async function EditCollectionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("catalogue:write");
  const { id } = await params;
  const collection = await ctx.db.get("collections", id);
  if (!collection) notFound();
  const sp = await searchParams;
  const products = (await ctx.db.find("products"))
    .filter((p) => p.status !== "archived" || collection.productIds.includes(p.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ id: p.id, name: p.name, note: p.status === "draft" ? "Draft" : p.status === "archived" ? "Archived" : undefined }));
  return (
    <>
      <PageHead title={collection.name} crumb={{ href: "/admin/collections", label: "Collections" }} sub={`/collections/${collection.id}`} />
      {one(sp.notice) === "created" && <Notice tone="ok">Collection created.</Notice>}
      <CollectionForm action={saveCollectionAction} collection={collection} products={products} />
      <Card title="Delete this collection" className="adm-danger">
        <p className="muted" style={{ marginBottom: "0.8rem" }}>The fragrances stay in the shop; only this group and its page go. If a category tile links here, change that tile first.</p>
        <ActionButton action={deleteCollectionAction} fields={{ id: collection.id }} variant="danger" size="md" confirm={`Delete ${collection.name}?`}>
          Delete collection
        </ActionButton>
      </Card>
    </>
  );
}
