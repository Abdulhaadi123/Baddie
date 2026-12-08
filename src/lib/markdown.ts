/**
 * A deliberately small markdown subset for editable pages: paragraphs, "- " and "1. " lists, **bold**, *italic* and
 * [links](/path). It produces a plain tree (never HTML), and links are limited to this site, https:, mailto: and tel:,
 * so whatever an editor types cannot inject markup or script into a page.
 */
export type Inline = { t: "text"; v: string } | { t: "strong"; c: Inline[] } | { t: "em"; c: Inline[] } | { t: "link"; href: string; c: Inline[] };
export type Block = { t: "p"; c: Inline[] } | { t: "ul"; items: Inline[][] } | { t: "ol"; items: Inline[][] };

/**
 * Browsers drop tabs and line breaks from addresses and read a backslash as a slash, so "/<tab>/evil.test" would open
 * another site. A control character or a backslash inside an address is never accepted.
 */
const hasUnsafeCharacter = (href: string): boolean => /[\\\u0000-\u001f\u007f]/.test(href.trim());

export const isSafeHref = (href: string): boolean => !hasUnsafeCharacter(href) && /^(\/(?![/\\])|https:\/\/|mailto:|tel:)/i.test(href.trim());
export const isInternalHref = (href: string): boolean => !hasUnsafeCharacter(href) && /^\/(?![/\\])/.test(href.trim());

const TOKEN = /\*\*(.+?)\*\*|\*(\S(?:[^*]*?\S)?)\*|\[([^\]]+)\]\(([^)\s]+)\)/;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let rest = src;
  while (rest) {
    const m = TOKEN.exec(rest);
    if (!m) {
      out.push({ t: "text", v: rest });
      break;
    }
    if (m.index > 0) out.push({ t: "text", v: rest.slice(0, m.index) });
    if (m[1] !== undefined) out.push({ t: "strong", c: parseInline(m[1]) });
    else if (m[2] !== undefined) out.push({ t: "em", c: parseInline(m[2]) });
    else if (isSafeHref(m[4])) out.push({ t: "link", href: m[4].trim(), c: parseInline(m[3]) });
    else out.push({ t: "text", v: m[3] });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of src.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    let paragraph: string[] = [];
    let list: { kind: "ul" | "ol"; items: string[] } | null = null;
    const flushParagraph = () => {
      if (paragraph.length) blocks.push({ t: "p", c: parseInline(paragraph.join(" ").trim()) });
      paragraph = [];
    };
    const flushList = () => {
      if (list) blocks.push({ t: list.kind, items: list.items.map(parseInline) });
      list = null;
    };
    for (const raw of chunk.split("\n")) {
      const line = raw.trimEnd();
      if (!line.trim()) continue;
      const b = BULLET.exec(line);
      const n = NUMBERED.exec(line);
      if (b || n) {
        flushParagraph();
        const kind = b ? "ul" : "ol";
        if (list && list.kind !== kind) flushList();
        (list ??= { kind, items: [] }).items.push((b ?? n)![1].trim());
      } else {
        flushList();
        paragraph.push(line.trim());
      }
    }
    flushParagraph();
    flushList();
  }
  return blocks;
}

/** Plain text of a markdown string, for search-engine markup and meta descriptions. */
export function markdownToText(src: string): string {
  const text = (nodes: Inline[]): string => nodes.map((n) => (n.t === "text" ? n.v : text(n.c))).join("");
  return parseMarkdown(src)
    .map((b) => (b.t === "p" ? text(b.c) : b.items.map(text).join("; ")))
    .join(" ");
}
