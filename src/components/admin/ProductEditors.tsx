"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Plus, Trash2, WandSparkles } from "lucide-react";
import { SIZE_OPTIONS, type SizedLine } from "@/data/catalog/sizes";
import type { SetItem, VariantOption } from "@/data/catalog/types";
import { useFormResult } from "./forms";

/**
 * The two row editors of the product form: sizes (for a single fragrance) and contents (for a set). Each keeps its rows
 * in state and hands them to the form as one JSON value in a hidden field, which the Server Action reads and re-checks.
 */

function FieldProblem({ name }: { name: string }) {
  const error = useFormResult().state.fieldErrors?.[name];
  return error ? (
    <p role="alert" className="adm-error">
      {error}
    </p>
  ) : null;
}

/** Keys for rows the person adds by clicking. Rows that exist when the page loads get keys made from their content instead, so the server and the browser agree on them. */
let counter = 0;
const nextKey = () => `added-${++counter}`;

/* ------------------------------------------------------------------------------------------------ sizes */

interface SizeRow {
  key: string;
  /** null for a size added in this form; existing sizes keep their code and their live stock */
  id: string | null;
  label: string;
  format: string;
  ml: string;
  priceDelta: string;
  stock: string;
  liveStock: number;
}

const fromVariant = (v: VariantOption, existing: boolean): SizeRow => ({
  key: `${existing ? "saved" : "std"}-${v.id}`,
  id: existing ? v.id : null,
  label: v.label,
  format: v.format ?? "",
  ml: String(v.ml),
  priceDelta: String(v.priceDelta ?? 0),
  stock: existing ? "0" : String(v.stock ?? 0),
  liveStock: v.stock ?? 0,
});

const blankRow = (): SizeRow => ({ key: nextKey(), id: null, label: "", format: "", ml: "", priceDelta: "0", stock: "0", liveStock: 0 });

const standardRows = (line: string): SizeRow[] => (line in SIZE_OPTIONS ? SIZE_OPTIONS[line as SizedLine].map((o) => fromVariant({ ...o, stock: 10 }, false)) : []);

function sizesJson(rows: SizeRow[]): string {
  const taken = new Set(rows.flatMap((r) => (r.id ? [r.id] : [])));
  const out = rows.map((r) => {
    const ml = Number(r.ml);
    let id = r.id;
    if (!id) {
      const base = `${Number.isFinite(ml) && ml > 0 ? Math.round(ml) : "size"}ml`;
      id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
    }
    return { id, label: r.label.trim() || (ml > 0 ? `${ml} ml` : ""), format: r.format.trim(), ml, priceDelta: Number(r.priceDelta || 0), stock: Number(r.stock || 0) };
  });
  return JSON.stringify(out);
}

export function SizesEditor({ initial, line, productId }: { initial: VariantOption[] | null; line: string; productId: string | null }) {
  const id = useId();
  // null means "the standard sizes of whichever line is chosen", so switching line on a new product updates the rows
  const [rows, setRows] = useState<SizeRow[] | null>(initial && initial.length ? initial.map((v) => fromVariant(v, !!productId)) : null);
  const current = rows ?? standardRows(line);
  const standard = standardRows(line);
  const missing = standard.filter((s) => !current.some((r) => Number(r.ml) === Number(s.ml)));
  const edit = (key: string, patch: Partial<SizeRow>) => setRows(current.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <div className="adm-field">
      <input type="hidden" name="variants" value={sizesJson(current)} />
      <div className="adm-rows" role="group" aria-labelledby={`${id}-title`}>
        <span id={`${id}-title`} className="sr">Sizes</span>
        {current.length === 0 && <p className="muted">No sizes yet. A single fragrance needs at least one.</p>}
        {current.map((r, i) => (
          <div key={r.key} className="adm-row-edit" style={{ ["--cols" as string]: 5 }}>
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-l${r.key}`}>Name</label>
              <input id={`${id}-l${r.key}`} aria-label={`Size ${i + 1}: name`} className="adm-input" value={r.label} maxLength={30} placeholder="10 ml" onChange={(e) => edit(r.key, { label: e.target.value })} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-f${r.key}`}>Format</label>
              <input id={`${id}-f${r.key}`} aria-label={`Size ${i + 1}: format`} className="adm-input" value={r.format} maxLength={30} placeholder="Roll-on" onChange={(e) => edit(r.key, { format: e.target.value })} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-m${r.key}`}>Millilitres</label>
              <input id={`${id}-m${r.key}`} aria-label={`Size ${i + 1}: millilitres`} className="adm-input" inputMode="numeric" value={r.ml} placeholder="10" onChange={(e) => edit(r.key, { ml: e.target.value.replace(/[^\d]/g, "") })} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-p${r.key}`}>Extra price (Rs)</label>
              <input id={`${id}-p${r.key}`} aria-label={`Size ${i + 1}: extra price in rupees`} className="adm-input" inputMode="numeric" value={r.priceDelta} placeholder="0" onChange={(e) => edit(r.key, { priceDelta: e.target.value.replace(/[^\d]/g, "") })} />
            </div>
            <div className="adm-field">
              {r.id ? (
                <>
                  <span className="adm-label">In stock</span>
                  <span className="adm-static">
                    <b>{r.liveStock}</b>&nbsp;·&nbsp;
                    {productId ? <Link href={`/admin/inventory?product=${productId}`}>change</Link> : null}
                  </span>
                </>
              ) : (
                <>
                  <label className="adm-label" htmlFor={`${id}-s${r.key}`}>Starting stock</label>
                  <input id={`${id}-s${r.key}`} aria-label={`Size ${i + 1}: starting stock`} className="adm-input" inputMode="numeric" value={r.stock} placeholder="0" onChange={(e) => edit(r.key, { stock: e.target.value.replace(/[^\d]/g, "") })} />
                </>
              )}
            </div>
            <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => setRows(current.filter((x) => x.key !== r.key))} aria-label={`Remove size ${r.label || i + 1}`}>
              <Trash2 size={14} aria-hidden="true" /> Remove
            </button>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: "0.7rem", flexWrap: "wrap" }}>
        <button type="button" className="adm-btn" onClick={() => setRows([...current, blankRow()])}>
          <Plus size={16} aria-hidden="true" /> Add a size
        </button>
        {missing.length > 0 && (
          <button type="button" className="adm-btn" data-variant="ghost" onClick={() => setRows([...current, ...missing])}>
            <WandSparkles size={16} aria-hidden="true" /> Add the standard {missing.map((m) => m.label).join(", ")} for this line
          </button>
        )}
      </div>
      <p className="adm-hint">The smallest size carries the normal price, so its extra price stays 0. Stock of an existing size is changed on the Inventory page, so a stale form can never overwrite a real count.</p>
      <FieldProblem name="variants" />
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ set contents */

export interface FragranceOption {
  id: string;
  name: string;
  sizes: { label: string; format: string; ml: number }[];
}

interface ContentRow {
  key: string;
  id: string;
  qty: string;
  size: string;
}

const sizeText = (s: { label: string; format: string }) => `${s.label}${s.format ? ` ${s.format.toLowerCase()}` : ""}`.trim();

export function ContentsEditor({ initial, fragrances, kind }: { initial: SetItem[]; fragrances: FragranceOption[]; kind: string }) {
  const id = useId();
  const [rows, setRows] = useState<ContentRow[]>(initial.map((c, i) => ({ key: `saved-${i}`, id: c.id, qty: String(c.qty), size: c.size })));
  const byId = new Map(fragrances.map((f) => [f.id, f]));
  const edit = (key: string, patch: Partial<ContentRow>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const isGift = kind === "gift-set";
  const value = JSON.stringify(rows.map((r) => ({ id: r.id, qty: Number(r.qty), size: r.size.trim() })));

  return (
    <div className="adm-field">
      <input type="hidden" name="contains" value={value} />
      <div className="adm-rows" role="group" aria-labelledby={`${id}-title`}>
        <span id={`${id}-title`} className="sr">Fragrances in the set</span>
        {rows.length === 0 && <p className="muted">Nothing in the set yet. A set needs at least two fragrances.</p>}
        {rows.map((r, i) => {
          const member = byId.get(r.id);
          const options = member?.sizes.map(sizeText) ?? [];
          return (
            <div key={r.key} className="adm-row-edit" style={{ ["--cols" as string]: 3 }}>
              <div className="adm-field">
                <label className="adm-label" htmlFor={`${id}-f${r.key}`}>Fragrance</label>
                <select
                  id={`${id}-f${r.key}`}
                  aria-label={`Set item ${i + 1}: fragrance`}
                  className="adm-select"
                  value={r.id}
                  onChange={(e) => {
                    const next = byId.get(e.target.value);
                    const first = next?.sizes[0];
                    edit(r.key, { id: e.target.value, size: isGift && first ? sizeText(first) : r.size });
                  }}
                >
                  <option value="">Choose…</option>
                  {fragrances.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="adm-field">
                <label className="adm-label" htmlFor={`${id}-s${r.key}`}>Size in the set</label>
                {isGift ? (
                  <select id={`${id}-s${r.key}`} aria-label={`Set item ${i + 1}: size`} className="adm-select" value={options.includes(r.size) ? r.size : ""} onChange={(e) => edit(r.key, { size: e.target.value })} disabled={!member}>
                    <option value="">{member ? "Choose…" : "Pick a fragrance first"}</option>
                    {options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input id={`${id}-s${r.key}`} aria-label={`Set item ${i + 1}: size`} className="adm-input" list={`${id}-d${r.key}`} value={r.size} maxLength={40} placeholder="5 ml mini" onChange={(e) => edit(r.key, { size: e.target.value })} />
                    <datalist id={`${id}-d${r.key}`}>
                      <option value="5 ml mini" />
                      {options.map((o) => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                  </>
                )}
              </div>
              <div className="adm-field">
                <label className="adm-label" htmlFor={`${id}-q${r.key}`}>How many</label>
                <input id={`${id}-q${r.key}`} aria-label={`Set item ${i + 1}: how many`} className="adm-input" inputMode="numeric" value={r.qty} onChange={(e) => edit(r.key, { qty: e.target.value.replace(/[^\d]/g, "") })} />
              </div>
              <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} aria-label={`Remove ${member?.name ?? `row ${i + 1}`} from the set`}>
                <Trash2 size={14} aria-hidden="true" /> Remove
              </button>
            </div>
          );
        })}
      </div>
      <div className="row" style={{ marginTop: "0.7rem" }}>
        <button type="button" className="adm-btn" onClick={() => setRows((all) => [...all, { key: nextKey(), id: "", qty: "1", size: "" }])}>
          <Plus size={16} aria-hidden="true" /> Add a fragrance
        </button>
      </div>
      <p className="adm-hint">
        {isGift
          ? "A gift set is priced from the sizes inside it, so each row must be a size that fragrance is sold in."
          : "A discovery set holds minis. Describe each one, like “5 ml mini”; it does not need to match a size sold on its own."}
      </p>
      <FieldProblem name="contains" />
    </div>
  );
}
