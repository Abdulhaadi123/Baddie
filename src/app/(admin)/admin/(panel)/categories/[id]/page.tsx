import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Card, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { categoryLinkSuggestions } from "@/server/services/admin/links";
import { deleteCategoryAction, saveCategoryAction } from "../actions";
import { CategoryForm } from "../CategoryForm";

export const metadata: Metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("catalogue:write");
  const { id } = await params;
  const category = await ctx.db.get("categories", id);
  if (!category) notFound();
  const sp = await searchParams;
  const [products, links] = await Promise.all([ctx.db.find("products"), categoryLinkSuggestions(ctx.db)]);
  const options = products.filter((p) => p.status === "active" || p.id === category.cover).sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, name: p.name }));
  return (
    <>
      <PageHead title={category.name} crumb={{ href: "/admin/categories", label: "Categories" }} sub={category.href} />
      {one(sp.notice) === "created" && <Notice tone="ok">Category created.</Notice>}
      <CategoryForm action={saveCategoryAction} category={category} products={options} links={links} />
      <Card title="Delete this category" className="adm-danger">
        <p className="muted" style={{ marginBottom: "0.8rem" }}>Only the tile goes. The fragrances it linked to stay in the shop.</p>
        <ActionButton action={deleteCategoryAction} fields={{ id: category.id }} variant="danger" size="md" confirm={`Delete ${category.name}?`}>
          Delete category
        </ActionButton>
      </Card>
    </>
  );
}
