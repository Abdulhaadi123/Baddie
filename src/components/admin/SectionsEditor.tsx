"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useFormResult } from "./forms";

/**
 * A list of "heading + text" rows the person can add to, remove and reorder: the sections of a policy page, and the
 * brand principles in Settings. Rows live in state and travel to the Server Action as one JSON value in a hidden field
 * (`sections` by default), which the action parses and checks again. A row that already has an id keeps it, so anchors
 * and "On this page" links stay stable when the text changes.
 */

interface Row {
  key: string;
  id: string | null;
  title: string;
  body: string;
}

export interface SectionDraft {
  id?: string;
  title: string;
  /** the text under the heading (called `text` for principles) */
  body: string;
}

export interface SectionsEditorProps {
  initial: SectionDraft[];
  /** the name of the hidden field, and of the key the field error is filed under */
  name?: string;
  /** what one row is called in labels: "section", "principle" */
  noun?: string;
  /** the key the text is sent under in the JSON: "body" for page sections, "text" for principles */
  bodyKey?: "body" | "text";
  headingPlaceholder?: string;
  headingMax?: number;
  bodyMax?: number;
  bodyRows?: number;
  max?: number;
  /** show the explanation of the markdown subset (pages only; principles are plain text) */
  formatting?: boolean;
  /** rows carry ids (pages) or not (principles) */
  ids?: boolean;
}

/** Keys for sections added by clicking. Existing sections get keys made from their id so the server and browser agree. */
let counter = 0;
const nextKey = () => `added-${++counter}`;

const toRows = (sections: SectionDraft[]): Row[] => sections.map((s, i) => ({ key: s.id ? `saved-${s.id}` : `saved-${i}`, id: s.id ?? null, title: s.title, body: s.body }));
const toJson = (rows: Row[], bodyKey: string, ids: boolean) => JSON.stringify(rows.map((r) => ({ ...(ids && r.id ? { id: r.id } : {}), title: r.title, [bodyKey]: r.body })));

export function SectionsEditor({ initial, name = "sections", noun = "section", bodyKey = "body", headingPlaceholder = "Delivery times", headingMax = 100, bodyMax = 8000, bodyRows = 7, max = 30, formatting = true, ids = true }: SectionsEditorProps) {
  const id = useId();
  const [rows, setRows] = useState<Row[]>(() => toRows(initial));
  const error = useFormResult().state.fieldErrors?.[name];
  const Noun = noun[0].toUpperCase() + noun.slice(1);

  const edit = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (index: number, by: -1 | 1) =>
    setRows((all) => {
      const to = index + by;
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  const remove = (key: string) => setRows((all) => all.filter((r) => r.key !== key));
  const add = () => setRows((all) => [...all, { key: nextKey(), id: null, title: "", body: "" }]);

  return (
    <div className="adm-field">
      <input type="hidden" name={name} value={toJson(rows, bodyKey, ids)} />
      {formatting && (
      <details className="adm-help">
        <summary>How to format the text</summary>
        <p>
          Leave a blank line between paragraphs. Start a line with <code>- </code> for a bulleted list or <code>1. </code> for a numbered one. Wrap words in{" "}
          <code>**two stars**</code> for bold or <code>*one star*</code> for italics, and write <code>[link text](/page)</code> for a link. Links can point to this shop, to
          https:// addresses, or be mailto: or tel: links. Nothing else is allowed, so the page cannot break.
        </p>
      </details>
      )}
      <div className="adm-rows" role="group" aria-labelledby={`${id}-title`}>
        <span id={`${id}-title`} className="sr">{Noun}s</span>
        {rows.length === 0 && <p className="muted">Nothing here yet.</p>}
        {rows.map((r, i) => (
          <div key={r.key} className="adm-section-edit">
            <div className="adm-section-head">
              <span className="adm-section-num" aria-hidden="true">{i + 1}</span>
              <div className="adm-field" style={{ flex: 1 }}>
                <label className="adm-label" htmlFor={`${id}-t${r.key}`}>Heading</label>
                <input id={`${id}-t${r.key}`} aria-label={`${Noun} ${i + 1}: heading`} className="adm-input" value={r.title} maxLength={headingMax} placeholder={headingPlaceholder} onChange={(e) => edit(r.key, { title: e.target.value })} />
              </div>
              <span className="row" style={{ gap: "0.15rem", flexWrap: "nowrap" }}>
                <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" disabled={i === 0} onClick={() => move(i, -1)} title={`Move ${noun} ${i + 1} up`}>
                  <ArrowUp size={15} aria-hidden="true" />
                  <span className="sr">Move {noun} {i + 1} up</span>
                </button>
                <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title={`Move ${noun} ${i + 1} down`}>
                  <ArrowDown size={15} aria-hidden="true" />
                  <span className="sr">Move {noun} {i + 1} down</span>
                </button>
                <button type="button" className="adm-btn adm-danger" data-variant="ghost" data-size="sm" onClick={() => remove(r.key)} title={`Remove ${noun} ${i + 1}`}>
                  <Trash2 size={15} aria-hidden="true" />
                  <span className="sr">Remove {noun} {i + 1}</span>
                </button>
              </span>
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-b${r.key}`}>Text</label>
              <textarea id={`${id}-b${r.key}`} aria-label={`${Noun} ${i + 1}: text`} className="adm-textarea" rows={bodyRows} maxLength={bodyMax} value={r.body} onChange={(e) => edit(r.key, { body: e.target.value })} />
            </div>
          </div>
        ))}
        <div>
          <button type="button" className="adm-btn" data-size="sm" onClick={add} disabled={rows.length >= max}>
            <Plus size={15} aria-hidden="true" /> Add {/^[aeiou]/i.test(noun) ? "an" : "a"} {noun}
          </button>
          {rows.length >= max && <span className="muted" style={{ marginLeft: "0.6rem" }}>That is the most there is room for.</span>}
        </div>
      </div>
      {error && (
        <p role="alert" className="adm-error">
          {error}
        </p>
      )}
    </div>
  );
}
