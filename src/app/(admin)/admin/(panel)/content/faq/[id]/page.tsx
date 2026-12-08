import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { saveFaqAction } from "../actions";
import { FaqForm } from "../FaqForm";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditFaqPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireStaffPage("content:write");
  const { id } = await params;
  const item = await ctx.db.get("faq", id);
  if (!item) notFound();
  const groups = [...new Set((await ctx.db.find("faq")).sort((a, b) => a.sortOrder - b.sortOrder).map((r) => r.group))];
  return (
    <>
      <PageHead title="Edit question" crumb={{ href: "/admin/content/faq", label: "FAQ" }} sub={item.q} />
      <Card>
        <FaqForm action={saveFaqAction} item={item} groups={groups} />
      </Card>
    </>
  );
}
