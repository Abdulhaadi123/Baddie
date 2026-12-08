import { notFound } from "next/navigation";
import { getCatalog } from "@/server/web/catalog";

export const dynamic = "force-dynamic";

/** Internal: lists every product render route, for scripts/render-products.py. Hidden unless NEXT_PUBLIC_QA=1. */
export default async function Page() {
  if (process.env.NEXT_PUBLIC_QA !== "1") notFound();
  return (
    <ul>
      {(await getCatalog()).products.map((p) => (
        <li key={p.slug}>
          <a href={`/qa/render/${p.slug}`}>{p.slug}</a>
        </li>
      ))}
    </ul>
  );
}
