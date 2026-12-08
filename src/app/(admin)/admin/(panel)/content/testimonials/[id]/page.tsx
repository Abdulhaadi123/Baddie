import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { saveTestimonialAction } from "../actions";
import { TestimonialForm } from "../TestimonialForm";

export const metadata: Metadata = { title: "Edit testimonial" };

export default async function EditTestimonialPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireStaffPage("content:write");
  const { id } = await params;
  const item = await ctx.db.get("testimonials", id);
  if (!item) notFound();
  return (
    <>
      <PageHead title={`Line from ${item.name}`} crumb={{ href: "/admin/content/testimonials", label: "Testimonials" }} />
      <Card>
        <TestimonialForm action={saveTestimonialAction} item={item} />
      </Card>
    </>
  );
}
