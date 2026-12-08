import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { saveCollectionAction } from "../actions";
import { CollectionForm } from "../CollectionForm";

export const metadata: Metadata = { title: "New collection" };

export default async function NewCollectionPage() {
  const { ctx } = await requireStaffPage("catalogue:write");
  const products = (await ctx.db.find("products")).filter((p) => p.status !== "archived").sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, name: p.name, note: p.status === "draft" ? "Draft" : undefined }));
  return (
    <>
      <PageHead title="New collection" crumb={{ href: "/admin/collections", label: "Collections" }} />
      <CollectionForm action={saveCollectionAction} collection={null} products={products} />
    </>
  );
}
