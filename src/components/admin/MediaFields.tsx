"use client";

import Image from "next/image";
import { useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Images, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useFormResult } from "./forms";

/**
 * Picture pickers for the product form. A picture is uploaded to `/api/admin/media` as soon as it is chosen (the server
 * checks the real file, not the name), and the form then carries the result as a small JSON value in a hidden field.
 * Pictures already in the library can be reused without uploading again.
 */

export interface Picture {
  src: string;
  alt: string;
  w: number;
  h: number;
}

export interface LibraryItem {
  url: string;
  filename: string;
  width: number;
  height: number;
  alt: string;
}

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const MAX_BYTES = 5 * 1024 * 1024;

async function upload(file: File): Promise<{ ok: true; item: LibraryItem } | { ok: false; error: string }> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return { ok: false, error: `“${file.name}” is not a PNG, JPEG, WebP or GIF picture.` };
  if (file.size > MAX_BYTES) return { ok: false, error: `“${file.name}” is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.` };
  const body = new FormData();
  body.set("file", file);
  try {
    const response = await fetch("/api/admin/media", { method: "POST", body });
    const data = (await response.json().catch(() => ({}))) as { error?: string; media?: { url: string; filename: string; width: number; height: number; alt: string } };
    if (response.status === 401) return { ok: false, error: "Your session has ended. Sign in again, then upload the picture." };
    if (!response.ok || !data.media) return { ok: false, error: data.error ?? "The upload did not work. Try again." };
    return { ok: true, item: { url: data.media.url, filename: data.media.filename, width: data.media.width, height: data.media.height, alt: data.media.alt } };
  } catch {
    return { ok: false, error: "The upload could not reach the server. Check your connection and try again." };
  }
}

const toPicture = (item: LibraryItem, fallbackAlt: string): Picture => ({ src: item.url, alt: item.alt || fallbackAlt, w: item.width, h: item.height });

function Preview({ picture, size = 120 }: { picture: Picture; size?: number }) {
  return <Image src={picture.src} alt="" width={size} height={Math.round((size * picture.h) / Math.max(1, picture.w))} sizes={`${size}px`} className="adm-media-img" />;
}

function Library({ items, taken, onPick, onClose }: { items: LibraryItem[]; taken: Set<string>; onPick: (item: LibraryItem) => void; onClose: () => void }) {
  return (
    <div className="adm-library-box">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong style={{ fontSize: "0.85rem" }}>Pictures already uploaded</strong>
        <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={onClose}>
          <X size={14} aria-hidden="true" /> Close
        </button>
      </div>
      {items.length === 0 ? (
        <p className="adm-hint">Nothing uploaded yet. Upload a picture and it will be kept here for next time.</p>
      ) : (
        <ul className="adm-library">
          {items.map((item) => (
            <li key={item.url}>
              <button type="button" onClick={() => onPick(item)} disabled={taken.has(item.url)} title={taken.has(item.url) ? "Already added" : item.filename} aria-label={`Use ${item.filename}`}>
                <Image src={item.url} alt="" width={96} height={96} sizes="96px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Opens the file chooser. The real input is visually hidden but stays keyboard-reachable, and the label shows its focus. */
function FileButton({ children, multiple, onFiles, busy }: { children: ReactNode; multiple?: boolean; onFiles: (files: File[]) => void; busy?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // choosing the same file again should still fire
    if (files.length) onFiles(files);
  };
  return (
    <label className="adm-btn adm-file" aria-disabled={busy || undefined}>
      {busy ? <span className="adm-spinner" aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
      {children}
      <input ref={ref} type="file" accept={ACCEPT} multiple={multiple} className="sr" onChange={change} disabled={busy} />
    </label>
  );
}

function useFieldError(name: string): string | undefined {
  return useFormResult().state.fieldErrors?.[name];
}

/** One picture (the product's main image). */
export function ImageField({ name, label, hint, initial, library, defaultAlt, empty = "No picture yet. The shop draws the bottle instead." }: { name: string; label: string; hint?: string; initial: Picture | null; library: LibraryItem[]; defaultAlt: string; /** what the preview says while nothing is chosen */ empty?: string }) {
  const id = useId();
  const [picture, setPicture] = useState<Picture | null>(initial);
  const [items, setItems] = useState(library);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const serverError = useFieldError(name);

  async function onFiles([file]: File[]) {
    setBusy(true);
    setProblem("");
    const result = await upload(file);
    setBusy(false);
    if (!result.ok) return setProblem(result.error);
    setItems((all) => [result.item, ...all.filter((i) => i.url !== result.item.url)]);
    setPicture(toPicture(result.item, defaultAlt));
  }

  return (
    <div className="adm-field">
      <span className="adm-label" id={`${id}-label`}>{label}</span>
      <input type="hidden" name={name} value={picture ? JSON.stringify(picture) : ""} />
      <div className="adm-media" role="group" aria-labelledby={`${id}-label`}>
        <div className="adm-media-preview">{picture ? <Preview picture={picture} size={180} /> : <span>{empty}</span>}</div>
        <div className="stack" style={{ gap: "0.6rem" }}>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <FileButton onFiles={onFiles} busy={busy}>{picture ? "Replace" : "Upload a picture"}</FileButton>
            <button type="button" className="adm-btn" onClick={() => setBrowsing((b) => !b)} aria-expanded={browsing}>
              <Images size={16} aria-hidden="true" /> Choose from uploads
            </button>
            {picture && (
              <button type="button" className="adm-btn" data-variant="ghost" onClick={() => setPicture(null)}>
                <Trash2 size={16} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
          {picture && (
            <div className="adm-field">
              <label className="adm-label" htmlFor={`${id}-alt`}>Describe the picture</label>
              <input id={`${id}-alt`} className="adm-input" value={picture.alt} maxLength={200} onChange={(e) => setPicture({ ...picture, alt: e.target.value })} placeholder={defaultAlt} />
              <p className="adm-hint">Read aloud by screen readers and shown when the picture cannot load.</p>
            </div>
          )}
          {hint && !problem && !serverError && <p className="adm-hint">{hint}</p>}
          {(problem || serverError) && (
            <p role="alert" className="adm-error">
              {problem || serverError}
            </p>
          )}
        </div>
      </div>
      {browsing && (
        <Library
          items={items}
          taken={new Set(picture ? [picture.src] : [])}
          onPick={(item) => {
            setPicture(toPicture(item, defaultAlt));
            setBrowsing(false);
          }}
          onClose={() => setBrowsing(false)}
        />
      )}
    </div>
  );
}

/** Several pictures in order (the product gallery). */
export function GalleryField({ name, label, hint, initial, library, defaultAlt, max = 8 }: { name: string; label: string; hint?: string; initial: Picture[]; library: LibraryItem[]; defaultAlt: string; max?: number }) {
  const id = useId();
  const [pictures, setPictures] = useState<Picture[]>(initial);
  const [items, setItems] = useState(library);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const serverError = useFieldError(name);
  const room = max - pictures.length;

  async function onFiles(files: File[]) {
    setBusy(true);
    setProblem("");
    const added: Picture[] = [];
    const fresh: LibraryItem[] = [];
    const notes: string[] = [];
    for (const file of files.slice(0, Math.max(0, room))) {
      const result = await upload(file);
      if (result.ok) {
        added.push(toPicture(result.item, defaultAlt));
        fresh.push(result.item);
      } else notes.push(result.error);
    }
    if (files.length > room) notes.push(`Only ${max} pictures fit in the gallery, so ${files.length - Math.max(0, room)} ${files.length - Math.max(0, room) === 1 ? "was" : "were"} left out.`);
    setBusy(false);
    setItems((all) => [...fresh, ...all.filter((i) => !fresh.some((f) => f.url === i.url))]);
    setPictures((all) => [...all, ...added]);
    setProblem(notes.join(" "));
  }

  const move = (i: number, by: -1 | 1) =>
    setPictures((all) => {
      const j = i + by;
      if (j < 0 || j >= all.length) return all;
      const copy = [...all];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  return (
    <div className="adm-field">
      <span className="adm-label" id={`${id}-label`}>
        {label} <i>(optional, up to {max})</i>
      </span>
      <input type="hidden" name={name} value={JSON.stringify(pictures)} />
      <div className="row" style={{ flexWrap: "wrap" }}>
        <FileButton multiple onFiles={onFiles} busy={busy}>Upload pictures</FileButton>
        <button type="button" className="adm-btn" onClick={() => setBrowsing((b) => !b)} aria-expanded={browsing} disabled={room <= 0}>
          <Images size={16} aria-hidden="true" /> Choose from uploads
        </button>
        <span className="muted" style={{ fontSize: "0.8rem" }}>{pictures.length} of {max}</span>
      </div>
      {browsing && (
        <Library
          items={items}
          taken={new Set(pictures.map((p) => p.src))}
          onPick={(item) => {
            setPictures((all) => (all.length < max ? [...all, toPicture(item, defaultAlt)] : all));
            if (room <= 1) setBrowsing(false);
          }}
          onClose={() => setBrowsing(false)}
        />
      )}
      {pictures.length > 0 && (
        <ol className="adm-gallery" aria-labelledby={`${id}-label`}>
          {pictures.map((p, i) => (
            <li key={`${p.src}-${i}`} className="adm-gallery-item">
              <div className="adm-media-preview" style={{ aspectRatio: "1" }}>
                <Preview picture={p} size={160} />
              </div>
              <input className="adm-input" value={p.alt} maxLength={200} aria-label={`Description of picture ${i + 1}`} placeholder={defaultAlt} onChange={(e) => setPictures((all) => all.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))} />
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="row" style={{ gap: "0.25rem" }}>
                  <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move picture ${i + 1} earlier`}>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => move(i, 1)} disabled={i === pictures.length - 1} aria-label={`Move picture ${i + 1} later`}>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </span>
                <button type="button" className="adm-btn" data-variant="ghost" data-size="sm" onClick={() => setPictures((all) => all.filter((_, k) => k !== i))} aria-label={`Remove picture ${i + 1}`}>
                  <Trash2 size={14} aria-hidden="true" /> Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {hint && !problem && !serverError && <p className="adm-hint">{hint}</p>}
      {(problem || serverError) && (
        <p role="alert" className={cn("adm-error")}>
          {problem || serverError}
        </p>
      )}
    </div>
  );
}
