import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { categoryLinkSuggestions } from "@/server/services/admin/links";
import { saveCategoryAction } from "../actions";
import { CategoryForm } from "../CategoryForm";

export const metadata: Metadata = { title: "New category" };

export default async function NewCategoryPage() {
  const { ctx } = await requireStaffPage("catalogue:write");
  const [products, links] = await Promise.all([ctx.db.find("products"), categoryLinkSuggestions(ctx.db)]);
  const options = products.filter((p) => p.status === "active").sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, name: p.name }));
  return (
    <>
      <PageHead title="New category" crumb={{ href: "/admin/categories", label: "Categories" }} />
      <CategoryForm action={saveCategoryAction} category={null} products={options} links={links} />
    </>
  );
}
