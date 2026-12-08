"use client";

import Link from "next/link";
import { useState } from "react";
import { PlaceholderHint } from "@/components/admin/PlaceholderHint";
import { SectionsEditor } from "@/components/admin/SectionsEditor";
import { AdminForm, CheckField, Input, Submit, Textarea, useFormResult, type FormAction } from "@/components/admin/forms";
import type { PageRecord } from "@/server/db/schema";

const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" });

/** The "Last updated" text, with a button that fills in today's date. */
function UpdatedField({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const error = useFormResult().state.fieldErrors?.updatedLabel;
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor="page-updated">
        Last updated <i>(shown on the page)</i>
      </label>
      <div className="row" style={{ gap: "0.5rem", flexWrap: "nowrap" }}>
        <input id="page-updated" name="updatedLabel" className="adm-input" value={value} maxLength={40} placeholder="8 December 2026" aria-invalid={!!error || undefined} onChange={(e) => setValue(e.target.value)} />
        <button type="button" className="adm-btn" data-size="sm" onClick={() => setValue(today())}>
          Use today
        </button>
      </div>
      {error && (
        <p role="alert" className="adm-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function PageForm({ action, page }: { action: FormAction; page: PageRecord }) {
  return (
    <AdminForm action={action}>
      <input type="hidden" name="id" value={page.id} />
      <Input label="Page title" name="title" defaultValue={page.title} required maxLength={100} hint="Also the name in the browser tab and in search results." />
      <Textarea label="Introduction" name="intro" defaultValue={page.intro} optional rows={3} maxLength={400} hint="One or two sentences under the title." />
      <UpdatedField initial={page.updatedLabel} />
      <CheckField name="sample" label="This is template text that still needs review" hint="While this is ticked the page tells visitors it is template text. Untick it once the wording has been checked, ideally by a lawyer for the privacy and terms pages." defaultChecked={page.sample} />
      <PlaceholderHint />
      <SectionsEditor initial={page.sections} />
      <div className="adm-savebar">
        <Submit variant="primary">Save page</Submit>
        <Link href="/admin/content/pages" className="adm-btn" data-variant="ghost">
          Cancel
        </Link>
        <Link href={`/${page.id}`} className="adm-btn" data-variant="ghost" target="_blank" rel="noopener">
          View the live page
        </Link>
      </div>
    </AdminForm>
  );
}
