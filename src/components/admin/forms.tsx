"use client";

import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { Check as CheckIcon } from "lucide-react";
import type { FormState } from "@/lib/form-state";
import { cn } from "@/lib/cn";

/**
 * The admin form kit. `AdminForm` runs a Server Action with `useActionState` and shares its result with the fields, so a
 * field can show its own error and keep what was typed when the server says no (React empties an uncontrolled form once
 * its action finishes). Every field takes the same props as the plain HTML element plus `label`, `hint` and `optional`.
 */
export type FormAction = (previous: FormState, form: FormData) => Promise<FormState>;

const FormContext = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });
export const useFormResult = () => useContext(FormContext);

/**
 * After a failed save, brings the first problem into view (and into focus when it is a field), so on a long form the
 * person is not left wondering why nothing happened. Renders nothing.
 */
function FocusProblem() {
  const { state } = useFormResult();
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!state.error) return;
    const form = marker.current?.closest("form");
    const target = form?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form?.querySelector<HTMLElement>(".adm-error") ?? form?.querySelector<HTMLElement>('.adm-notice[data-tone="bad"]');
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    if (target.matches("input, select, textarea")) target.focus({ preventScroll: true });
  }, [state]);
  return <span ref={marker} hidden />;
}

export function AdminForm({ action, children, className, hideError }: { action: FormAction; children: ReactNode; className?: string; hideError?: boolean }) {
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  return (
    <form action={formAction} className={cn("adm-form", className)}>
      <FormContext.Provider value={{ state, pending }}>
        <FocusProblem />
        {state.error && !hideError && (
          <div role="alert" className="adm-notice" data-tone="bad">
            {state.error}
          </div>
        )}
        {children}
      </FormContext.Provider>
    </form>
  );
}

function useField(name: string | undefined) {
  const { state } = useFormResult();
  const error = name ? state.fieldErrors?.[name] : undefined;
  const echoed = name && state.values ? state.values[name] : undefined;
  return { error, echoed, submitted: !!state.values };
}

function Wrap({ id, label, optional, hint, error, children, className }: { id: string; label?: ReactNode; optional?: boolean; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("adm-field", className)}>
      {label && (
        <label htmlFor={id} className="adm-label">
          {label} {optional && <i>(optional)</i>}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="adm-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="adm-error">
          {error}
        </p>
      )}
    </div>
  );
}

type Common = { label?: ReactNode; hint?: ReactNode; optional?: boolean; wrapClassName?: string };
const described = (id: string, error?: string, hint?: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export function Input({ label, hint, optional, wrapClassName, id: given, name, defaultValue, className, ...rest }: Common & ComponentProps<"input">) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return (
    <Wrap id={id} label={label} optional={optional} hint={hint} error={error} className={wrapClassName}>
      <input id={id} name={name} key={String(echoed ?? "")} defaultValue={value} aria-invalid={!!error || undefined} aria-describedby={described(id, error, hint)} className={cn("adm-input", className)} {...rest} />
    </Wrap>
  );
}

export function Textarea({ label, hint, optional, wrapClassName, id: given, name, defaultValue, className, ...rest }: Common & ComponentProps<"textarea">) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return (
    <Wrap id={id} label={label} optional={optional} hint={hint} error={error} className={wrapClassName}>
      <textarea id={id} name={name} key={String(echoed ?? "")} defaultValue={value} aria-invalid={!!error || undefined} aria-describedby={described(id, error, hint)} className={cn("adm-textarea", className)} {...rest} />
    </Wrap>
  );
}

export function Select({
  label, hint, optional, wrapClassName, id: given, name, defaultValue, className, options, placeholder, ...rest
}: Common & Omit<ComponentProps<"select">, "children"> & { options: readonly (string | { value: string; label: string; disabled?: boolean })[]; placeholder?: string }) {
  const auto = useId();
  const id = given ?? `f${auto}`;
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return (
    <Wrap id={id} label={label} optional={optional} hint={hint} error={error} className={wrapClassName}>
      <select id={id} name={name} key={String(echoed ?? "")} defaultValue={value} aria-invalid={!!error || undefined} aria-describedby={described(id, error, hint)} className={cn("adm-select", className)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={v.value} value={v.value} disabled={"disabled" in v ? v.disabled : undefined}>
              {v.label}
            </option>
          );
        })}
      </select>
    </Wrap>
  );
}

export function CheckField({ label, hint, name, defaultChecked, value = "on", className, ...rest }: { label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  const { echoed, submitted } = useField(name);
  const checked = submitted ? (Array.isArray(echoed) ? echoed.includes(String(value)) : echoed === String(value)) : defaultChecked;
  return (
    <label className={cn("adm-check", className)}>
      <input type="checkbox" name={name} value={value} key={String(submitted)} defaultChecked={checked} {...rest} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/** The form's main button. Shows a spinner while the action runs and the server's answer beside it afterwards. */
export function Submit({ children, variant = "primary", className, message = true, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "accent" | "default" | "danger"; message?: boolean }) {
  const { state, pending } = useFormResult();
  return (
    <div className="adm-form-actions">
      <button type="submit" disabled={pending || rest.disabled} data-variant={variant === "default" ? undefined : variant} className={cn("adm-btn", className)} {...rest}>
        {pending && <span className="adm-spinner" aria-hidden="true" />}
        {children}
      </button>
      {message && !pending && state.ok && state.message && (
        <span role="status" className="row" style={{ color: "var(--adm-ok)", fontWeight: 650, gap: "0.3rem" }}>
          <CheckIcon size={16} aria-hidden="true" /> {state.message}
        </span>
      )}
    </div>
  );
}

/**
 * A one-click action (mark as paid, delete, publish) as its own tiny form. With `confirm` the first click only asks
 * "Are you sure?" and the action runs on the second.
 */
export function ActionButton({
  action, fields, children, variant, size = "sm", confirm, className, title,
}: {
  action: FormAction;
  fields?: Record<string, string>;
  children: ReactNode;
  variant?: "primary" | "accent" | "danger" | "ghost";
  size?: "sm" | "md";
  confirm?: string;
  className?: string;
  title?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  const [armed, setArmed] = useState(false);
  return (
    <form action={formAction} className={cn("row", className)} style={{ gap: "0.4rem", display: "inline-flex" }}>
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {confirm && armed ? (
        <>
          <span className="muted" role="alert">{confirm}</span>
          <button type="submit" disabled={pending} data-variant={variant === "danger" ? "danger" : "accent"} data-size={size === "sm" ? "sm" : undefined} className="adm-btn" onClick={() => setTimeout(() => setArmed(false), 0)}>
            {pending && <span className="adm-spinner" aria-hidden="true" />}Yes
          </button>
          <button type="button" data-variant="ghost" data-size={size === "sm" ? "sm" : undefined} className="adm-btn" onClick={() => setArmed(false)}>
            Cancel
          </button>
        </>
      ) : confirm ? (
        <button type="button" title={title} data-variant={variant} data-size={size === "sm" ? "sm" : undefined} className="adm-btn" onClick={() => setArmed(true)}>
          {children}
        </button>
      ) : (
        <button type="submit" title={title} disabled={pending} data-variant={variant} data-size={size === "sm" ? "sm" : undefined} className="adm-btn">
          {pending && <span className="adm-spinner" aria-hidden="true" />}
          {children}
        </button>
      )}
      {state.error && (
        <span role="alert" className="adm-error" style={{ margin: 0 }}>
          {state.error}
        </span>
      )}
      {state.ok && state.message && !pending && (
        <span role="status" className="muted">
          {state.message}
        </span>
      )}
    </form>
  );
}

/**
 * A colour picker that submits its value as `#rrggbb`. With `optional` there is a "None" button, and an empty value is
 * submitted (the field is then left out of the product).
 */
export function ColorField({ label, hint, name, defaultValue, optional, fallback = "#000000" }: { label: ReactNode; hint?: ReactNode; name: string; defaultValue?: string | null; optional?: boolean; fallback?: string }) {
  const auto = useId();
  const id = `c${auto}`;
  const { state } = useFormResult();
  const echoed = state.values?.[name];
  const start = typeof echoed === "string" ? echoed : defaultValue ?? (optional ? "" : fallback);
  const [value, setValue] = useState(start);
  const error = state.fieldErrors?.[name];
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <div className="adm-swatch-field" data-empty={!value || undefined}>
        <input id={id} type="color" value={value || fallback} onChange={(e) => setValue(e.target.value)} aria-describedby={described(id, error, hint)} aria-invalid={!!error || undefined} />
        <input type="hidden" name={name} value={value} />
        <code>{value || "none"}</code>
        {optional && value && (
          <button type="button" data-variant="ghost" data-size="sm" className="adm-btn" onClick={() => setValue("")}>
            None
          </button>
        )}
      </div>
    </Wrap>
  );
}

/** A password box with a show/hide switch. */
export function PasswordInput({ label, hint, name, autoComplete, minLength, required = true, wrapClassName, defaultValue }: { label: ReactNode; hint?: ReactNode; name: string; autoComplete: string; minLength?: number; required?: boolean; wrapClassName?: string; defaultValue?: string }) {
  const auto = useId();
  const id = `p${auto}`;
  const [shown, setShown] = useState(false);
  const { state } = useFormResult();
  const error = state.fieldErrors?.[name];
  return (
    <Wrap id={id} label={label} hint={hint} error={error} className={wrapClassName}>
      <div style={{ position: "relative" }}>
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          required={required}
          defaultValue={defaultValue}
          aria-invalid={!!error || undefined}
          aria-describedby={described(id, error, hint)}
          className="adm-input"
          style={{ paddingRight: "4.2rem" }}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} data-variant="ghost" data-size="sm" className="adm-btn" style={{ position: "absolute", right: "0.25rem", top: "0.22rem", height: "1.85rem" }}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
    </Wrap>
  );
}
