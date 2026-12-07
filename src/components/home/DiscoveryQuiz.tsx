"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TLink } from "@/components/shell/Transition";
import { FAMILIES, INTENSITY_LABEL, MOODS, type FamilyId, type MoodId, type ProductSummary } from "@/data/catalog";
import { useLiveCatalog } from "@/lib/commerce/live";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { cn } from "@/lib/cn";
import { useQuizStore } from "@/store/useShopperStore";

interface Option {
  id: string;
  label: string;
  sub: string;
}

const WHERE: (Option & { moods: MoodId[]; families: FamilyId[] })[] = [
  { id: "night", label: "A dark room, good music", sub: "Late, loud, close", moods: ["fearless", "magnetic"], families: ["amber", "woody"] },
  { id: "golden", label: "Golden hour, linen shirt", sub: "Soft, warm, effortless", moods: ["soft-power", "effortless"], families: ["floral", "fresh", "aquatic"] },
  { id: "allday", label: "Everywhere, all day", sub: "Bright, fast, a little playful", moods: ["playful", "electric"], families: ["citrus", "gourmand"] },
];
const LOUD: (Option & { value: number })[] = [
  { id: "whisper", label: "A whisper", sub: "Close to the skin", value: 2 },
  { id: "present", label: "Present", sub: "Noticed up close", value: 3 },
  { id: "unmissable", label: "Unmissable", sub: "Noticed from the door", value: 5 },
];

interface Answers {
  where?: string;
  loud?: string;
  family?: FamilyId;
}

function score(p: ProductSummary, a: Answers): number {
  let s = p.popularity / 200;
  const where = WHERE.find((w) => w.id === a.where);
  if (where) {
    s += p.moods.filter((m) => where.moods.includes(m)).length * 2;
    s += p.families.filter((f) => where.families.includes(f)).length;
  }
  const loud = LOUD.find((l) => l.id === a.loud);
  if (loud) s += 3 - Math.abs(p.intensity - loud.value);
  if (a.family) s += p.families[0] === a.family ? 4 : p.families.includes(a.family) ? 2.5 : 0;
  if (p.stock <= 0) s -= 10;
  return s;
}

const STEPS = ["where", "loud", "family"] as const;

/**
 * "Find your flag": three questions, one match. Scoring is transparent (mood, intensity and scent family each add
 * points) and everything stays in the browser. The result can go straight into the bag.
 */
export function DiscoveryQuiz() {
  const catalog = useLiveCatalog();
  const add = useAddToBag();
  const save = useQuizStore((s) => s.save);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const done = step >= STEPS.length;

  const ranked = useMemo(() => (done ? [...catalog].sort((a, b) => score(b, answers) - score(a, answers)) : []), [catalog, answers, done]);
  const match = ranked[0];

  const choose = (patch: Answers) => {
    const next = { ...answers, ...patch };
    setAnswers(next);
    if (step === STEPS.length - 1) {
      const top = [...catalog].sort((a, b) => score(b, next) - score(a, next))[0];
      if (top) save({ family: next.family ?? "", mood: next.where ?? "", productId: top.id });
    }
    setStep((s) => s + 1);
  };
  const reset = () => {
    setAnswers({});
    setStep(0);
  };

  const family = match ? FAMILIES.find((f) => f.id === match.families[0]) : undefined;

  return (
    <section id="discover" className="theme-bone section-y-sm" aria-labelledby="discover-title">
      <div className="page-container">
        <SectionTitle
          eyebrow="Find your flag"
          id="discover-title"
          title={<>Three questions. <em>One match.</em></>}
          intro="No account, no email. Tell us where it is going, how loud it should be and which note you reach for, and we will point at one."
        />

        <div className="card mt-12 overflow-hidden" aria-live="polite">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-8">
            <p className="eyebrow tnum">{done ? "Your match" : `Question ${step + 1} of ${STEPS.length}`}</p>
            <div className="flex items-center gap-4">
              {step > 0 && !done && (
                <button type="button" onClick={() => setStep((s) => s - 1)} className="inline-flex h-9 items-center gap-2 rounded-full px-4 font-display text-sm font-bold ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back
                </button>
              )}
              {done && (
                <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-2 rounded-full px-4 font-display text-sm font-bold ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start again
                </button>
              )}
            </div>
          </div>
          <div className="h-1.5 bg-fg/10" aria-hidden="true">
            <div className="h-1.5 rounded-r-full bg-flag transition-[width] duration-700 [transition-timing-function:var(--ease-out-expo)]" style={{ width: `${(Math.min(step, STEPS.length) / STEPS.length) * 100}%` }} />
          </div>

          {!done && (
            <div key={step} className="quiz-step px-5 py-10 sm:px-8 sm:py-14">
              <h3 className="display-md max-w-[22ch]">{step === 0 ? "Where is it going?" : step === 1 ? "How much of a statement?" : "Pick a note to start from."}</h3>
              <div className={cn("mt-10 grid gap-3", step === 2 ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3")}>
                {step === 0 &&
                  WHERE.map((o) => (
                    <button key={o.id} type="button" onClick={() => choose({ where: o.id })} className="quiz-option">
                      <span className="display-sm">{o.label}</span>
                      <span className="micro">{o.sub}</span>
                    </button>
                  ))}
                {step === 1 &&
                  LOUD.map((o) => (
                    <button key={o.id} type="button" onClick={() => choose({ loud: o.id })} className="quiz-option">
                      <span className="display-sm">{o.label}</span>
                      <span className="micro">{o.sub}</span>
                    </button>
                  ))}
                {step === 2 &&
                  FAMILIES.map((f) => (
                    <button key={f.id} type="button" onClick={() => choose({ family: f.id })} className="quiz-option">
                      <span className="display-sm">{f.name}</span>
                      <span className="micro">{f.blurb}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {done && match && (
            <div className="quiz-step grid gap-10 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-16">
              <TLink href={`/product/${match.slug}`} className="group relative block aspect-[3/4] overflow-hidden rounded-[1.75rem] shadow-lift" style={{ background: match.wash }} data-cursor="View">
                <div className="absolute inset-0 transition-transform duration-[900ms] [transition-timing-function:var(--ease-out-expo)] group-hover:scale-105">
                  <ProductImage product={match} sizes="(min-width: 1024px) 26rem, 90vw" />
                </div>
              </TLink>
              <div className="flex flex-col justify-center gap-7">
                <p className="eyebrow text-accent-text">Your flag</p>
                <h3 className="display-xl">{match.name}</h3>
                <p className="voice text-2xl text-muted">{match.tagline}</p>
                <ul className="flex flex-wrap gap-2">
                  {[family?.name, `${INTENSITY_LABEL[match.intensity]} intensity`, ...match.moods.map((m) => MOODS.find((x) => x.id === m)?.label)].filter(Boolean).map((t) => (
                    <li key={t} className="chip !h-8 !text-[0.78rem]">
                      {t}
                    </li>
                  ))}
                </ul>
                <p className="max-w-[48ch] leading-relaxed text-muted">
                  Opens with {match.notes.top.slice(0, 2).join(" and ").toLowerCase()}, settles into {match.notes.heart[0].toLowerCase()}, and dries down to {match.notes.base.slice(0, 2).join(" and ").toLowerCase()}.
                </p>
                <Price price={match.salePrice ?? match.price} compareAt={match.salePrice ? match.price : undefined} size="lg" />
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={match.stock <= 0} onClick={() => add(match.id)} className="btn btn-flag btn-lg">
                    {match.stock <= 0 ? "Sold out" : "Add to bag"}
                  </button>
                  <TLink href={`/product/${match.slug}`} className="btn btn-ghost btn-lg">
                    See the fragrance <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </TLink>
                </div>
                {ranked.length > 2 && (
                  <p className="micro border-t border-line pt-5">
                    Also close:{" "}
                    {ranked.slice(1, 3).map((p, i) => (
                      <span key={p.id}>
                        {i > 0 && ", "}
                        <TLink href={`/product/${p.slug}`} className="link-line text-fg">
                          {p.name}
                        </TLink>
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
