import { notFound } from "next/navigation";
import { PRODUCT_BY_SLUG, PRODUCTS } from "@/data/catalog";
import { RenderStage } from "./RenderStage";

export const dynamicParams = false;
export const generateStaticParams = () => PRODUCTS.map((p) => ({ slug: p.slug }));

/** Internal: renders one product on its wash-coloured stage for the image pipeline. Hidden unless NEXT_PUBLIC_QA=1. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  if (process.env.NEXT_PUBLIC_QA !== "1") notFound();
  const { slug } = await params;
  const product = PRODUCT_BY_SLUG[slug];
  if (!product) notFound();
  return <RenderStage spec={product.vial} wash={product.wash} />;
}
