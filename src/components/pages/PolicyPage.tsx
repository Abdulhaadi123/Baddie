import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalLayout } from "@/components/pages/LegalLayout";
import { Markdown } from "@/components/pages/Markdown";
import { PageIntro } from "@/components/shop/PageIntro";
import { markdownToText } from "@/lib/markdown";
import { getPage } from "@/server/web/catalog";

/** "Shipping and delivery" becomes Shipping <em>and delivery</em>; a single-word-tail title italicises its last word. */
export function emphasizeTitle(title: string): ReactNode {
  const and = title.indexOf(" and ");
  if (and > 0) return <>{title.slice(0, and)} <em>{title.slice(and + 1)}</em></>;
  const i = title.lastIndexOf(" ");
  return i > 0 ? <>{title.slice(0, i)} <em>{title.slice(i + 1)}</em></> : title;
}

/** The title and description of a policy page come from the page itself, so renaming it in the admin panel renames the tab too. */
export async function policyMetadata(slug: string): Promise<Metadata> {
  const page = await getPage(slug);
  if (!page) return {};
  return { title: page.title, description: markdownToText(page.intro).slice(0, 200), alternates: { canonical: `/${slug}` } };
}

/**
 * A policy page whose text lives in the database (Content → Pages in the admin panel). `before` is for facts that come
 * from Settings rather than text, such as the delivery fee cards on the shipping page.
 */
export async function PolicyPage({ slug, crumb, eyebrow, aside, before }: { slug: string; crumb: string; eyebrow: string; aside?: ReactNode; before?: ReactNode }) {
  const page = await getPage(slug);
  if (!page) notFound();
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: crumb }]}
        eyebrow={eyebrow}
        title={emphasizeTitle(page.title)}
        intro={markdownToText(page.intro)}
        aside={aside}
      />
      <LegalLayout
        sections={page.sections.map((s) => ({ id: s.id, title: s.title, body: <Markdown source={s.body} /> }))}
        updated={page.updatedLabel}
        sample={page.sample}
      >
        {before}
      </LegalLayout>
    </>
  );
}
