import { TEMPLATE_PLACEHOLDERS } from "@/lib/template";

/** A short explanation of the {{placeholders}} that edited copy can use, with the full list tucked into a disclosure. */
export function PlaceholderHint() {
  return (
    <details className="adm-help">
      <summary>Mention store facts that stay up to date</summary>
      <p>
        Write a name in double curly braces, like <code>{"{{returnWindowDays}}"}</code>, and the site fills it in from Settings when the page is shown. Change the
        delivery fee or the return window once and every sentence that mentions it follows.
      </p>
      <p className="adm-placeholders">
        {TEMPLATE_PLACEHOLDERS.map((p) => (
          <code key={p}>{`{{${p}}}`}</code>
        ))}
      </p>
    </details>
  );
}
