import { notFound } from "next/navigation";
import { PRODUCTS } from "@/data/catalog";

/** Internal: lists every product render route, for scripts/render-products.py. Hidden unless NEXT_PUBLIC_QA=1. */
export default function Page() {
  if (process.env.NEXT_PUBLIC_QA !== "1") notFound();
  return (
    <ul>
      {PRODUCTS.map((p) => (
        <li key={p.slug}>
          <a href={`/qa/render/${p.slug}`}>{p.slug}</a>
        </li>
      ))}
    </ul>
  );
}
