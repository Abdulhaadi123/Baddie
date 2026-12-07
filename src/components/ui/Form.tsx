"use client";

import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/cn";

function Shell({ id, label, error, hint, optional, children, className }: { id: string; label: string; error?: string; hint?: string; optional?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label flex items-baseline justify-between gap-3">
        <span>{label}</span>
        {optional && <span className="normal-case tracking-normal opacity-70">Optional</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="micro mt-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="field-error flex items-center gap-1.5">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  );
}

const describe = (id: string, error?: string, hint?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export function Field({
  label, error, hint, optional, className, id: given, trailing, ...input
}: { label: string; error?: string; hint?: string; optional?: boolean; /** a small control inside the right edge of the input, e.g. a show-password toggle */ trailing?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      {trailing ? (
        <div className="relative">
          <input id={id} aria-invalid={!!error || undefined} aria-describedby={describe(id, error, hint)} className="field !pr-14" {...input} />
          <div className="absolute inset-y-0 right-2 flex items-center">{trailing}</div>
        </div>
      ) : (
        <input id={id} aria-invalid={!!error || undefined} aria-describedby={describe(id, error, hint)} className="field" {...input} />
      )}
    </Shell>
  );
}

export function SelectField({
  label, error, hint, optional, className, id: given, options, placeholder, ...select
}: {
  label: string; error?: string; hint?: string; optional?: boolean; placeholder?: string;
  options: readonly string[] | readonly { value: string; label: string }[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <select id={id} aria-invalid={!!error || undefined} aria-describedby={describe(id, error, hint)} className="field" {...select}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          );
        })}
      </select>
    </Shell>
  );
}

export function TextAreaField({
  label, error, hint, optional, className, id: given, ...area
}: { label: string; error?: string; hint?: string; optional?: boolean } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional} className={className}>
      <textarea id={id} aria-invalid={!!error || undefined} aria-describedby={describe(id, error, hint)} className={cn("field min-h-32 resize-y")} {...area} />
    </Shell>
  );
}

export function CheckField({ label, hint, className, ...input }: { label: ReactNode; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3.5 text-[0.95rem] leading-snug", className)}>
      <span className="relative mt-0.5 grid h-5 w-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-md bg-surface ring-1 ring-fg/30 transition-colors checked:bg-fg checked:ring-fg"
          {...input}
        />
        <Check className="pointer-events-none relative h-3.5 w-3.5 text-bg opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden="true" />
      </span>
      <span>
        {label}
        {hint && <span className="micro mt-0.5 block">{hint}</span>}
      </span>
    </label>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "success" | "warning" | "error"; children: ReactNode; className?: string }) {
  const palette = {
    info: "bg-fg/[0.05] text-muted",
    success: "bg-ok/10 text-fg",
    warning: "bg-brass/15 text-fg",
    error: "bg-flag/10 text-fg",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-2xl px-5 py-4 text-[0.92rem] leading-relaxed", palette, className)}>
      {children}
    </div>
  );
}

/** A form's main action with a built-in busy state. */
export function SubmitButton({ busy, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button {...rest} type={rest.type ?? "submit"} disabled={rest.disabled || busy} className={cn("btn btn-solid btn-lg", className)}>
      {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />}
      {children}
    </button>
  );
}
