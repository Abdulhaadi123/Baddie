import { notFound } from "next/navigation";
import { getCatalogApi } from "@/server/web/catalog";
import { RenderStage } from "./RenderStage";

export const dynamic = "force-dynamic";

/** Internal: renders one product on its wash-coloured stage for the image pipeline. Hidden unless NEXT_PUBLIC_QA=1. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  if (process.env.NEXT_PUBLIC_QA !== "1") notFound();
  const { slug } = await params;
  const product = (await getCatalogApi()).bySlug.get(slug);
  if (!product) notFound();
  return <RenderStage spec={product.vial} wash={product.wash} />;
}
