import type { ReactNode } from "react";
import { TLink } from "@/components/shell/Transition";
import { isInternalHref, parseMarkdown, type Inline } from "@/lib/markdown";

/**
 * Renders the editable-page markdown subset (see lib/markdown.ts). The parser produces a plain tree, never HTML, and
 * only lets same-site, https:, mailto: and tel: links through, so text typed into the admin panel cannot add markup.
 */
function Inlines({ nodes }: { nodes: Inline[] }): ReactNode {
  return nodes.map((n, i) => {
    if (n.t === "text") return n.v;
    if (n.t === "strong") return <strong key={i}><Inlines nodes={n.c} /></strong>;
    if (n.t === "em") return <em key={i}><Inlines nodes={n.c} /></em>;
    return isInternalHref(n.href) ? (
      <TLink key={i} href={n.href}><Inlines nodes={n.c} /></TLink>
    ) : (
      <a key={i} href={n.href} {...(n.href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Inlines nodes={n.c} /></a>
    );
  });
}

export function Markdown({ source }: { source: string }) {
  return (
    <>
      {parseMarkdown(source).map((b, i) =>
        b.t === "p" ? (
          <p key={i}><Inlines nodes={b.c} /></p>
        ) : b.t === "ul" ? (
          <ul key={i}>{b.items.map((it, j) => <li key={j}><Inlines nodes={it} /></li>)}</ul>
        ) : (
          <ol key={i}>{b.items.map((it, j) => <li key={j}><Inlines nodes={it} /></li>)}</ol>
        )
      )}
    </>
  );
}
