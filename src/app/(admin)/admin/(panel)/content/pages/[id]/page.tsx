import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { PageForm } from "../PageForm";
import { savePageAction } from "../actions";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireStaffPage("content:write");
  const { id } = await params;
  const page = await ctx.db.get("pages", id);
  if (!page) notFound();
  return (
    <>
      <PageHead title={`Edit “${page.title}”`} crumb={{ href: "/admin/content/pages", label: "Policy pages" }} />
      <Card>
        <PageForm action={savePageAction} page={page} />
      </Card>
    </>
  );
}
