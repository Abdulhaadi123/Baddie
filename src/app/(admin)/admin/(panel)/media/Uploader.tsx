"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";

const MAX_BYTES = 5 * 1024 * 1024;

/** Uploads one or many pictures to the library, one request each, and reports every file on its own line. */
export function Uploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ name: string; ok: boolean; text: string }[]>([]);

  async function send(files: File[]) {
    setBusy(true);
    const out: typeof lines = [];
    for (const file of files) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
        out.push({ name: file.name, ok: false, text: "Not a PNG, JPEG, WebP or GIF picture." });
        continue;
      }
      if (file.size > MAX_BYTES) {
        out.push({ name: file.name, ok: false, text: `${(file.size / 1024 / 1024).toFixed(1)} MB is over the 5 MB limit.` });
        continue;
      }
      const body = new FormData();
      body.set("file", file);
      try {
        const response = await fetch("/api/admin/media", { method: "POST", body });
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        out.push(response.ok ? { name: file.name, ok: true, text: "Uploaded." } : { name: file.name, ok: false, text: response.status === 401 ? "Your session has ended. Sign in again." : data.error ?? "The upload did not work." });
      } catch {
        out.push({ name: file.name, ok: false, text: "Could not reach the server." });
      }
    }
    setLines(out);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="stack">
      <label className="adm-btn adm-file" data-variant="primary" aria-disabled={busy || undefined}>
        {busy ? <span className="adm-spinner" aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
        Upload pictures
        <input
          ref={input}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr"
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void send(files);
          }}
        />
      </label>
      {lines.length > 0 && (
        <ul className="adm-lines" aria-live="polite" style={{ border: "1px solid var(--adm-line)", borderRadius: "0.6rem" }}>
          {lines.map((l, i) => (
            <li key={`${l.name}-${i}`} style={{ justifyContent: "space-between" }}>
              <span>{l.name}</span>
              <span style={{ color: l.ok ? "var(--adm-ok)" : "var(--adm-bad)" }} role={l.ok ? "status" : "alert"}>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
