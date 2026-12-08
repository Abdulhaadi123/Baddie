"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useFormResult } from "./forms";
import type { PickableProduct } from "./ProductPicker";

/**
 * The home page's "house favourites" row: an ordered list the person builds by adding fragrances and moving them up or
 * down. Submits `homeFeaturedIds` once per fragrance, in the order shown.
 */
export function FeaturedPicker({ products, selected, name = "homeFeaturedIds", max = 12 }: { products: PickableProduct[]; selected: string[]; name?: string; max?: number }) {
  const id = useId();
  const [ids, setIds] = useState<string[]>(() => selected.filter((s) => products.some((p) => p.id === s)));
  const [adding, setAdding] = useState("");
  const error = useFormResult().state.fieldErrors?.[name];
  const byId = new Map(products.map((p) => [p.id, p]));
  const available = products.filter((p) => !ids.includes(p.id) && !p.note);

  const move = (index: number, by: -1 | 1) =>
    setIds((all) => {
      const to = index + by;
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  const add = () => {
    if (!adding || ids.length >= max) return;
    setIds((all) => [...all, adding]);
    setAdding("");
  };

  return (
    <div className="adm-field">
      {ids.map((v) => (
        <input key={v} type="hidden" name={name} value={v} />
      ))}
      <span className="adm-label" id={`${id}-label`}>
        House favourites <i>({ids.length} of {max})</i>
      </span>
      {ids.length === 0 ? (
        <p className="muted">Nothing chosen. The row is filled with popular fragrances instead.</p>
      ) : (
        <ol className="adm-ordered" aria-labelledby={`${id}-label`}>
          {ids.map((v, i) => {
            const p = byId.get(v);
            return (
              <li key={v}>
                <span className="adm-ordered-num" aria-hidden="true">{i + 1}</span>
                <span className="adm-ordered-name">
                  {p?.name ?? v}
                  {p?.note && <small> · {p.note}</small>}
                </span>
                <span className="row" style={{ gap: "0.15rem", flexWrap: "nowrap" }}>
                  <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" disabled={i === 0} onClick={() => move(i, -1)} title={`Move ${p?.name ?? v} earlier`}>
                    <ArrowUp size={15} aria-hidden="true" />
                    <span className="sr">Move {p?.name ?? v} earlier</span>
                  </button>
                  <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" disabled={i === ids.length - 1} onClick={() => move(i, 1)} title={`Move ${p?.name ?? v} later`}>
                    <ArrowDown size={15} aria-hidden="true" />
                    <span className="sr">Move {p?.name ?? v} later</span>
                  </button>
                  <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => setIds((all) => all.filter((x) => x !== v))} title={`Remove ${p?.name ?? v}`}>
                    <X size={15} aria-hidden="true" />
                    <span className="sr">Remove {p?.name ?? v}</span>
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <div className="row" style={{ gap: "0.5rem", flexWrap: "nowrap", marginTop: "0.6rem" }}>
        <label className="sr" htmlFor={`${id}-add`}>Fragrance to add</label>
        <select id={`${id}-add`} className="adm-select" value={adding} onChange={(e) => setAdding(e.target.value)} disabled={available.length === 0 || ids.length >= max}>
          <option value="">{available.length === 0 ? "Every fragrance is already in the list" : "Choose a fragrance to add"}</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button type="button" className="adm-btn" data-size="sm" onClick={add} disabled={!adding || ids.length >= max}>
          <Plus size={15} aria-hidden="true" /> Add
        </button>
      </div>
      <p className="adm-hint">Shown in this order on the home page. Anything that goes off sale is skipped, and the row is topped up with popular fragrances if it ends up short.</p>
      {error && (
        <p role="alert" className="adm-error">
          {error}
        </p>
      )}
    </div>
  );
}
