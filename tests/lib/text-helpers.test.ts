import { describe, expect, it } from "vitest";
import { announcementKey, announcementText } from "@/lib/announcement";
import { formatPKR } from "@/lib/format";
import { isInternalHref, isSafeHref, markdownToText, parseInline, parseMarkdown, type Block, type Inline } from "@/lib/markdown";
import { normalizeWhatsapp } from "@/lib/phone";
import { isSlug, slugify } from "@/lib/slug";
import { DEFAULT_SETTINGS, expressAvailableIn, socialLinks, whatsappLink, type PublicSettings } from "@/lib/store-settings";
import { TEMPLATE_PLACEHOLDERS, fillTemplate, settingsVars } from "@/lib/template";
import { describeAgent } from "@/lib/user-agent";

const text = (v: string): Inline => ({ t: "text", v });

/** Every node of a parsed document, however deeply nested. */
function* walk(nodes: Inline[]): Generator<Inline> {
  for (const n of nodes) {
    yield n;
    if (n.t !== "text") yield* walk(n.c);
  }
}
const inlinesOf = (blocks: Block[]): Inline[] => blocks.flatMap((b) => (b.t === "p" ? [...walk(b.c)] : b.items.flatMap((item) => [...walk(item)])));

/** A StoreSettings value is a PublicSettings value with two extra fields, so a copy of the defaults can stand in for one. */
const publicSettings = (change: Partial<PublicSettings> = {}): PublicSettings => ({ ...structuredClone(DEFAULT_SETTINGS), ...change });

describe("links in editable text", () => {
  it("allows this site, https, mail and phone links", () => {
    for (const href of ["/", "/shipping", "/products/red-flag?size=10ml#notes", "https://instagram.com/baddie", "HTTPS://EXAMPLE.TEST", "mailto:hello@baddie.example", "tel:+923001234567", "  /padded  "]) {
      expect(isSafeHref(href), href).toBe(true);
    }
  });

  it("refuses everything that could leave the site unnoticed or run code", () => {
    for (const href of ["", " ", "//evil.test", "/\\evil.test", "\\\\evil.test", "http://evil.test", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "  javascript:alert(1)", "data:text/html;base64,PHNjcmlwdD4=", "vbscript:msgbox(1)", "ftp://files.test", "file:///etc/passwd", "evil.test", "www.evil.test", "#top"]) {
      expect(isSafeHref(href), href).toBe(false);
    }
  });

  it("refuses the tricks browsers undo: a tab, a line break or a backslash inside an address", () => {
    for (const href of ["/\t/evil.test", "/\n/evil.test", "/\r\n/evil.test", "/a\\b", "/ok\u0000", "https://x.test/\t/y", "mailto:a@b.test\u0000"]) {
      expect(isSafeHref(href), JSON.stringify(href)).toBe(false);
      expect(isInternalHref(href), JSON.stringify(href)).toBe(false);
    }
    expect(isSafeHref("mailto:a@b.test?subject=Hello World")).toBe(true); // a plain space is fine
    expect(isSafeHref("/shop?q=red flag")).toBe(true);
    expect(isSafeHref("\t/faq\n")).toBe(true); // padding is trimmed, as before
  });

  it("tells links within the site from the rest", () => {
    expect(isInternalHref("/faq")).toBe(true);
    expect(isInternalHref("//evil.test")).toBe(false);
    expect(isInternalHref("https://baddie.example")).toBe(false);
    expect(isInternalHref("mailto:a@b.test")).toBe(false);
  });
});

describe("parseInline", () => {
  it("returns plain text as one piece", () => {
    expect(parseInline("Just words.")).toEqual([text("Just words.")]);
    expect(parseInline("")).toEqual([]);
  });

  it("understands bold, italic and links, in order, with the text between them", () => {
    expect(parseInline("Hello **bold** and *it* and [link](/x).")).toEqual([
      text("Hello "),
      { t: "strong", c: [text("bold")] },
      text(" and "),
      { t: "em", c: [text("it")] },
      text(" and "),
      { t: "link", href: "/x", c: [text("link")] },
      text("."),
    ]);
  });

  it("nests formatting inside a link, and a link inside bold", () => {
    expect(parseInline("[**Free** delivery](/shipping)")).toEqual([{ t: "link", href: "/shipping", c: [{ t: "strong", c: [text("Free")] }, text(" delivery")] }]);
    expect(parseInline("**see [FAQ](/faq)**")).toEqual([{ t: "strong", c: [text("see "), { t: "link", href: "/faq", c: [text("FAQ")] }] }]);
  });

  it("leaves arithmetic and stray stars alone", () => {
    expect(parseInline("2 * 3 * 4")).toEqual([text("2 * 3 * 4")]);
    expect(parseInline("a lone * star")).toEqual([text("a lone * star")]);
  });

  it("keeps only the words of a link whose address is not allowed", () => {
    for (const bad of ["javascript:alert(1)", "//evil.test", "http://evil.test", "data:text/html,hi", "/\\evil.test"]) {
      const nodes = [...walk(parseInline(`[click here](${bad})`))];
      expect(nodes.some((n) => n.t === "link"), bad).toBe(false);
      expect(nodes.filter((n) => n.t === "text").map((n) => (n as { v: string }).v).join(""), bad).toContain("click here");
    }
  });

  it("never turns typed markup into anything but text", () => {
    expect(parseInline("<script>alert(1)</script>")).toEqual([text("<script>alert(1)</script>")]);
    expect(parseInline('<img src=x onerror="alert(1)">')).toEqual([text('<img src=x onerror="alert(1)">')]);
    expect(parseInline("[<b>x</b>](/ok)")).toEqual([{ t: "link", href: "/ok", c: [text("<b>x</b>")] }]);
  });
});

describe("parseMarkdown", () => {
  it("joins the lines of a paragraph and splits paragraphs at blank lines", () => {
    expect(parseMarkdown("First line\nsecond line\n\nNext paragraph")).toEqual([
      { t: "p", c: [text("First line second line")] },
      { t: "p", c: [text("Next paragraph")] },
    ]);
  });

  it("reads bulleted and numbered lists, with any of the usual markers", () => {
    expect(parseMarkdown("- one\n- **two**\n* three\n• four")).toEqual([{ t: "ul", items: [[text("one")], [{ t: "strong", c: [text("two")] }], [text("three")], [text("four")]] }]);
    expect(parseMarkdown("1. a\n2) b\n10. c")).toEqual([{ t: "ol", items: [[text("a")], [text("b")], [text("c")]] }]);
  });

  it("starts a new list when the kind changes, and ends one when plain text follows", () => {
    expect(parseMarkdown("- a\n1. b")).toEqual([
      { t: "ul", items: [[text("a")]] },
      { t: "ol", items: [[text("b")]] },
    ]);
    expect(parseMarkdown("Intro\n- a\n- b\nOutro")).toEqual([
      { t: "p", c: [text("Intro")] },
      { t: "ul", items: [[text("a")], [text("b")]] },
      { t: "p", c: [text("Outro")] },
    ]);
  });

  it("does not mistake bold or italic at the start of a line for a bullet", () => {
    expect(parseMarkdown("**Note:** read this\n\n*Maybe* later")).toEqual([
      { t: "p", c: [{ t: "strong", c: [text("Note:")] }, text(" read this")] },
      { t: "p", c: [{ t: "em", c: [text("Maybe")] }, text(" later")] },
    ]);
  });

  it("copes with Windows line endings, blank input and extra blank lines", () => {
    expect(parseMarkdown("A\r\n\r\nB")).toHaveLength(2);
    expect(parseMarkdown("A\n\n\n\n\nB")).toHaveLength(2);
    expect(parseMarkdown("")).toEqual([]);
    expect(parseMarkdown("   \n\n \t ")).toEqual([]);
  });

  it("produces plain text for search engines and previews", () => {
    expect(markdownToText("**Free** delivery over [Rs 6,000](/shipping).\n\n- one\n- *two*")).toBe("Free delivery over Rs 6,000. one; two");
    expect(markdownToText("")).toBe("");
  });

  const NASTY = [
    "[x](javascript:alert(1))", "[x](JAVASCRIPT:alert(1))", "[x]( javascript:alert(1))", "[x](java\tscript:alert(1))", "[x](data:text/html;base64,PHNjcmlwdD4=)",
    "[x](//evil.test)", "[x](/\\evil.test)", "[x](http://evil.test)", "[x](vbscript:msgbox(1))", "**[x](javascript:alert(1))**", "*[x](javascript:alert(1))*",
    "- [x](javascript:alert(1))", "1. [x](data:text/html,hi)", "[[x](javascript:alert(1))](/ok)", "[x](/ok)(javascript:alert(1))", "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>", "[<img src=x onerror=alert(1)>](/ok)", "&lt;script&gt;", "\u0000[x](javascript:alert(1))",
  ];

  it("only ever yields text, bold, italic and links, and every link is one the site allows", () => {
    for (const src of NASTY) {
      for (const n of inlinesOf(parseMarkdown(src))) {
        expect(["text", "strong", "em", "link"], src).toContain(n.t);
        if (n.t === "link") expect(isSafeHref(n.href), `${src} → ${n.href}`).toBe(true);
      }
    }
  });

  it("holds that line for thousands of random mixes of the characters that matter", () => {
    let seed = 20261208;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pieces = ["[", "]", "(", ")", "*", "**", "- ", "1. ", "\n", "\n\n", "javascript:", "https://", "mailto:", "tel:", "/", "//", "\\", " ", "x", "<b>", "alert(1)", "data:", "•"];
    for (let run = 0; run < 3000; run++) {
      const src = Array.from({ length: 1 + Math.floor(random() * 30) }, () => pieces[Math.floor(random() * pieces.length)]).join("");
      const blocks = parseMarkdown(src);
      for (const n of inlinesOf(blocks)) if (n.t === "link") expect(isSafeHref(n.href), JSON.stringify(src)).toBe(true);
      expect(typeof markdownToText(src)).toBe("string");
    }
  });
});

describe("{{placeholders}} in editable text", () => {
  it("fills them in, with or without spaces inside the braces, as often as they appear", () => {
    const vars = { storeName: "BADDIE", fee: "Rs 300" };
    expect(fillTemplate("Welcome to {{storeName}}.", vars)).toBe("Welcome to BADDIE.");
    expect(fillTemplate("{{ storeName }} / {{storeName}} / {{  fee}}", vars)).toBe("BADDIE / BADDIE / Rs 300");
    expect(fillTemplate("no placeholders here", vars)).toBe("no placeholders here");
  });

  it("leaves a placeholder it does not know visible, so a typo is easy to spot", () => {
    expect(fillTemplate("Fee: {{standardFe}}", { standardFee: "Rs 300" })).toBe("Fee: {{standardFe}}");
    expect(fillTemplate("{{}} {{ }} {{a b}} {a} {{a}", { a: "A" })).toBe("{{}} {{ }} {{a b}} {a} {{a}");
  });

  it("inserts a value exactly as it is: no second round of filling, no special replacement patterns", () => {
    expect(fillTemplate("{{a}}", { a: "{{b}}", b: "X" })).toBe("{{b}}");
    expect(fillTemplate("{{a}}", { a: "$& $1 $$ $` $'" })).toBe("$& $1 $$ $` $'");
  });

  it("only fills what was given: names every object has (constructor, toString) stay visible", () => {
    expect(fillTemplate("{{constructor}} {{toString}} {{__proto__}} {{hasOwnProperty}} {{valueOf}}", {})).toBe("{{constructor}} {{toString}} {{__proto__}} {{hasOwnProperty}} {{valueOf}}");
  });

  it("fills an empty value with nothing", () => {
    expect(fillTemplate("Free over {{t}}.", { t: "" })).toBe("Free over .");
  });
});

describe("settingsVars", () => {
  it("offers exactly the placeholders the admin panel documents", () => {
    expect(Object.keys(settingsVars(publicSettings())).sort()).toEqual([...TEMPLATE_PLACEHOLDERS].sort());
  });

  it("takes every value from the live settings", () => {
    const vars = settingsVars(publicSettings({ name: "Baddie Co", email: "care@baddie.example", phone: "0300 1234567", hours: "Daily 10–6", address: "12 Gulberg, Lahore", returnWindowDays: 14, freeShippingThreshold: 8000 }));
    expect(vars).toMatchObject({
      storeName: "Baddie Co",
      email: "care@baddie.example",
      phone: "0300 1234567",
      hours: "Daily 10–6",
      address: "12 Gulberg, Lahore",
      returnWindowDays: "14",
      freeShippingThreshold: formatPKR(8000),
      standardLabel: "Standard delivery",
      standardEta: "3–5 working days",
      standardFee: formatPKR(300),
      expressLabel: "Express delivery",
      expressEta: "1–2 working days",
      expressFee: formatPKR(500),
      expressCities: "Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan",
    });
  });

  it("says nothing about free delivery when it is switched off, and copes with a missing option", () => {
    const off = settingsVars(publicSettings({ freeShippingThreshold: 0, delivery: [{ id: "standard", label: "Courier", eta: "Soon", fee: 250, enabled: true }] }));
    expect(off.freeShippingThreshold).toBe("");
    expect(off).toMatchObject({ standardLabel: "Courier", standardEta: "Soon", standardFee: formatPKR(250), expressLabel: "Express delivery", expressEta: "", expressFee: formatPKR(0) });
  });

  it("follows a change of fee into every sentence that mentions it", () => {
    const copy = "Standard delivery is {{standardFee}} (free over {{freeShippingThreshold}}).";
    const before = fillTemplate(copy, settingsVars(publicSettings()));
    const after = fillTemplate(copy, settingsVars(publicSettings({ freeShippingThreshold: 9000, delivery: DEFAULT_SETTINGS.delivery.map((d) => (d.id === "standard" ? { ...d, fee: 350 } : d)) })));
    expect(before).toBe(`Standard delivery is ${formatPKR(300)} (free over ${formatPKR(6000)}).`);
    expect(after).toBe(`Standard delivery is ${formatPKR(350)} (free over ${formatPKR(9000)}).`);
  });
});

describe("the announcement bar", () => {
  const bar = (enabled: boolean, copy: string) => publicSettings({ announcement: { enabled, text: copy, href: "" } });

  it("shows nothing when it is off or empty", () => {
    expect(announcementText(bar(false, "Free delivery!"))).toBe("");
    expect(announcementText(bar(true, ""))).toBe("");
    expect(announcementText(bar(true, "   \n  "))).toBe("");
  });

  it("fills in placeholders and tidies the spacing", () => {
    expect(announcementText(bar(true, "  Free delivery over {{freeShippingThreshold}}\n   on  all orders. "))).toBe(`Free delivery over ${formatPKR(6000)} on all orders.`);
    expect(announcementText(bar(true, "Hello {{nobody}}"))).toBe("Hello {{nobody}}");
  });

  it("gives each message its own short fingerprint, so closing one does not hide the next", () => {
    const a = announcementKey("Free delivery over Rs 6,000");
    expect(announcementKey("Free delivery over Rs 6,000")).toBe(a);
    expect(announcementKey("Free delivery over Rs 7,000")).not.toBe(a);
    expect(announcementKey("free delivery over Rs 6,000")).not.toBe(a);
    expect(announcementKey("")).toMatch(/^[0-9a-z]+$/);
    expect(a).toMatch(/^[0-9a-z]{1,8}$/);
    // the cookie holds this value, so it must not carry the message itself
    expect(a).not.toContain("delivery");
  });
});

describe("slugs", () => {
  it("turns names into tidy web addresses", () => {
    expect(slugify("Velvet Riot & Co.")).toBe("velvet-riot-and-co");
    expect(slugify("  --Hello__World--  ")).toBe("hello-world");
    expect(slugify("L'Air du Temps")).toBe("lair-du-temps");
    expect(slugify("Rs 6,000 Gift Set")).toBe("rs-6-000-gift-set");
    expect(slugify("Red   Flag\t10ml")).toBe("red-flag-10ml");
    expect(slugify("Black Flag")).toBe("black-flag");
  });

  it("leaves nothing for names with no letters or digits, which callers must refuse", () => {
    expect(slugify("***")).toBe("");
    expect(slugify("")).toBe("");
    expect(isSlug(slugify("夜"))).toBe(false);
  });

  it("recognises a valid slug", () => {
    for (const s of ["red-flag", "a", "a1-b2-c3", "10ml", "2026"]) expect(isSlug(s), s).toBe(true);
    for (const s of ["", "Red-Flag", "red_flag", "red--flag", "-red", "red-", "red flag", "red/flag", "../red", "red.flag", "rouge-é"]) expect(isSlug(s), s).toBe(false);
  });

  it("makes slugs that always pass the check, unless nothing is left", () => {
    for (const name of ["Velvet Riot & Co.", "  --x--  ", "A  B", "L'Air du Temps", "10ml / 30ml", "ÀÉÎ test", "Black Flag №2"]) {
      const slug = slugify(name);
      expect(slug === "" || isSlug(slug), `${name} → ${slug}`).toBe(true);
    }
  });
});

describe("WhatsApp numbers", () => {
  it("writes a number the way wa.me wants it: digits only, country code first", () => {
    for (const typed of ["0300 1234567", "+92 300 1234567", "92-300-1234567", "(0300) 123-4567", "00 92 300 1234567", "+92.300.1234567", " 923001234567 "]) {
      expect(normalizeWhatsapp(typed), typed).toBe("923001234567");
    }
    expect(normalizeWhatsapp("+1 (415) 555-2671")).toBe("14155552671");
    expect(normalizeWhatsapp("+44 20 7946 0958")).toBe("442079460958");
  });

  it("returns empty for empty, and anything that is not a number as typed, so the settings check can explain", () => {
    expect(normalizeWhatsapp("")).toBe("");
    expect(normalizeWhatsapp("   ")).toBe("");
    expect(normalizeWhatsapp("call me")).toBe("call me");
    expect(normalizeWhatsapp("0300-ABC-4567")).toBe("0300-ABC-4567");
    expect(normalizeWhatsapp("<script>")).toBe("<script>");
  });
});

describe("whatsappLink, socialLinks and where express delivery goes", () => {
  it("makes a wa.me link, with the message encoded, or nothing when there is no number", () => {
    expect(whatsappLink({ whatsappNumber: "" })).toBeNull();
    expect(whatsappLink({ whatsappNumber: "923001234567" })).toBe("https://wa.me/923001234567?text=Hello%20BADDIE%2C%20I%20have%20a%20question%20about%20an%20order.");
    expect(whatsappLink({ whatsappNumber: "923001234567" }, "a&b=c d#e")).toBe("https://wa.me/923001234567?text=a%26b%3Dc%20d%23e");
  });

  it("shows only profiles with an https address, trimmed, in a fixed order", () => {
    expect(socialLinks({ socials: { instagram: " https://instagram.com/baddie ", tiktok: "http://tiktok.com/x", youtube: "javascript:alert(1)" } })).toEqual([{ id: "instagram", label: "Instagram", url: "https://instagram.com/baddie" }]);
    expect(socialLinks({ socials: { instagram: "", tiktok: "instagram.com/baddie", youtube: "" } })).toEqual([]);
    expect(socialLinks({ socials: { instagram: "https://i.test/a", tiktok: "HTTPS://t.test/b", youtube: "https://y.test/c" } }).map((s) => s.id)).toEqual(["instagram", "tiktok", "youtube"]);
  });

  it("offers express delivery in the listed cities, ignoring case and spacing, and everywhere when none are listed", () => {
    const cities = { expressCities: ["Karachi", "Lahore"] };
    expect(expressAvailableIn(cities)).toBe(true);
    expect(expressAvailableIn(cities, "")).toBe(true);
    expect(expressAvailableIn(cities, "karachi")).toBe(true);
    expect(expressAvailableIn(cities, "  LAHORE ")).toBe(true);
    expect(expressAvailableIn(cities, "Quetta")).toBe(false);
    expect(expressAvailableIn(cities, "Kara")).toBe(false);
    expect(expressAvailableIn({ expressCities: [] }, "Quetta")).toBe(true);
  });
});

describe("describeAgent", () => {
  const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

  it("names the browser and the system for the list of signed-in devices", () => {
    expect(describeAgent(CHROME_WINDOWS)).toBe("Chrome on Windows");
    expect(describeAgent(`${CHROME_WINDOWS} Edg/120.0.0.0`)).toBe("Edge on Windows");
    expect(describeAgent(`${CHROME_WINDOWS} OPR/105.0.0.0`)).toBe("Opera on Windows");
    expect(describeAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15")).toBe("Safari on macOS");
    expect(describeAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")).toBe("Chrome on macOS");
    expect(describeAgent("Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0")).toBe("Firefox on Linux");
    expect(describeAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1")).toBe("Safari on iOS");
    expect(describeAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")).toBe("Chrome on Android");
    expect(describeAgent("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")).toBe("Chrome on ChromeOS");
  });

  it("says so when it cannot tell, and never repeats what the header said", () => {
    expect(describeAgent(null)).toBe("Unknown device");
    expect(describeAgent(undefined)).toBe("Unknown device");
    expect(describeAgent("")).toBe("Unknown device");
    expect(describeAgent("curl/8.4.0")).toBe("Browser");
    expect(describeAgent("<script>alert(1)</script>")).toBe("Browser");
    expect(describeAgent("x".repeat(5000))).toBe("Browser");
  });
});
