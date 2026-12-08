"use client";

import { useId, useState } from "react";
import { useFormResult } from "./forms";

export interface PickableProduct {
  id: string;
  name: string;
  /** shown beside the name, e.g. "Draft" */
  note?: string;
}

/**
 * Choose which products belong to a collection, and which of them is on its tile. The cover can only be one of the
 * chosen products, so its list shrinks and grows as boxes are ticked. Submits `productIds` (repeated) and `cover`.
 */
export function ProductPicker({ products, selected, cover, name = "productIds", coverName = "cover", coverLabel = "Cover fragrance" }: { products: PickableProduct[]; selected: string[]; cover: string; name?: string; coverName?: string; coverLabel?: string }) {
  const id = useId();
  const [chosen, setChosen] = useState(() => new Set(selected));
  const [picked, setPicked] = useState(cover);
  const [filter, setFilter] = useState("");
  const { state } = useFormResult();
  const listError = state.fieldErrors?.[name];
  const coverError = state.fieldErrors?.[coverName];
  const needle = filter.trim().toLowerCase();
  const shown = products.filter((p) => !needle || p.name.toLowerCase().includes(needle));
  const coverOptions = products.filter((p) => chosen.has(p.id));
  const coverValue = chosen.has(picked) ? picked : (coverOptions[0]?.id ?? "");

  const toggle = (productId: string, on: boolean) =>
    setChosen((all) => {
      const next = new Set(all);
      if (on) next.add(productId);
      else next.delete(productId);
      return next;
    });

  return (
    <div className="adm-form">
      <div className="adm-field">
        <label className="adm-label" htmlFor={`${id}-filter`}>
          Fragrances <i>({chosen.size} chosen)</i>
        </label>
        <input id={`${id}-filter`} type="search" className="adm-input" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Type to narrow the list" autoComplete="off" />
        <ul className="adm-picklist" aria-label="Fragrances in this group" aria-describedby={listError ? `${id}-err` : undefined}>
          {shown.map((p) => (
            <li key={p.id}>
              <label className="adm-check">
                <input type="checkbox" name={name} value={p.id} checked={chosen.has(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} />
                <span>
                  {p.name}
                  {p.note && <small>{p.note}</small>}
                </span>
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="muted">No fragrance matches that.</li>}
        </ul>
        {listError && (
          <p id={`${id}-err`} role="alert" className="adm-error">
            {listError}
          </p>
        )}
      </div>
      <div className="adm-field">
        <label className="adm-label" htmlFor={`${id}-cover`}>{coverLabel}</label>
        <select id={`${id}-cover`} name={coverName} className="adm-select" value={coverValue} onChange={(e) => setPicked(e.target.value)} aria-invalid={!!coverError || undefined}>
          {coverOptions.length === 0 && <option value="">Tick at least one fragrance first</option>}
          {coverOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <p className="adm-hint">Its picture sits on the tile. It has to be one of the fragrances above.</p>
        {coverError && (
          <p role="alert" className="adm-error">
            {coverError}
          </p>
        )}
      </div>
    </div>
  );
}
