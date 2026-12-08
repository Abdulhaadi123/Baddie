"use client";

import { createContext, useActionState, useContext, type ComponentProps, type ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { Field, CheckField as BaseCheck, Notice, SelectField as BaseSelect, SubmitButton, TextAreaField as BaseTextArea } from "@/components/ui/Form";
import { PasswordField as BasePassword } from "@/components/account/PasswordField";
import { cn } from "@/lib/cn";
import type { FormState } from "@/lib/form-state";

/**
 * The storefront's form kit for Server Actions. `ShopForm` runs the action with `useActionState` and shares the answer
 * with its fields, so each field can show its own error and keep what was typed when the server says no (React empties an
 * uncontrolled form once its action finishes). Passwords are never handed back.
 */
export type ShopAction = (previous: FormState, form: FormData) => Promise<FormState>;

const ResultContext = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });
export const useShopFormResult = () => useContext(ResultContext);

type ViewProps = { children: ReactNode; className?: string; /** hide the success/error banners (the caller shows its own) */ hideNotice?: boolean };

/** The form itself, for screens that run `useActionState` themselves because they change what they show once the action succeeds. */
export function ShopFormView({ state, action, pending, children, className, hideNotice }: ViewProps & { state: FormState; action: (form: FormData) => void; pending: boolean }) {
  return (
    <form action={action} noValidate className={cn("grid gap-5", className)}>
      <ResultContext.Provider value={{ state, pending }}>
        {!hideNotice && state.error && <Notice tone="error">{state.error}</Notice>}
        {!hideNotice && state.ok && state.message && (
          <Notice tone="success" className="flex items-start gap-3">
            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
            <span>{state.message}</span>
          </Notice>
        )}
        {children}
      </ResultContext.Provider>
    </form>
  );
}

export function ShopForm({ action, ...rest }: ViewProps & { action: ShopAction }) {
  const [state, formAction, pending] = useActionState(action, {} as FormState);
  return <ShopFormView state={state} action={formAction} pending={pending} {...rest} />;
}

function useField(name: string | undefined) {
  const { state } = useShopFormResult();
  return { error: name ? state.fieldErrors?.[name] : undefined, echoed: name && state.values ? state.values[name] : undefined, submitted: !!state.values };
}

export function TextField({ name, defaultValue, ...rest }: ComponentProps<typeof Field>) {
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return <Field {...rest} name={name} key={String(echoed ?? "")} defaultValue={value} error={error ?? rest.error} />;
}

export function PasswordField({ name, ...rest }: ComponentProps<typeof BasePassword>) {
  const { error } = useField(name);
  return <BasePassword {...rest} name={name} error={error ?? rest.error} />;
}

export function SelectField({ name, defaultValue, ...rest }: ComponentProps<typeof BaseSelect>) {
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return <BaseSelect {...rest} name={name} key={String(echoed ?? "")} defaultValue={value} error={error ?? rest.error} />;
}

export function TextAreaField({ name, defaultValue, ...rest }: ComponentProps<typeof BaseTextArea>) {
  const { error, echoed } = useField(name);
  const value = typeof echoed === "string" ? echoed : defaultValue;
  return <BaseTextArea {...rest} name={name} key={String(echoed ?? "")} defaultValue={value} error={error ?? rest.error} />;
}

/** A checkbox that stays as the shopper left it after a failed submit, and shows its own error underneath. */
export function CheckBox({ name, defaultChecked, ...rest }: ComponentProps<typeof BaseCheck>) {
  const { error, echoed, submitted } = useField(name);
  const checked = submitted ? (Array.isArray(echoed) ? echoed.includes("on") : echoed === "on") : defaultChecked;
  return (
    <div>
      <BaseCheck {...rest} name={name} key={String(submitted)} defaultChecked={checked} />
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function SubmitBar({ children, className, danger, ...rest }: Omit<ComponentProps<typeof SubmitButton>, "busy"> & { /** the red button, for destructive actions */ danger?: boolean }) {
  const { pending } = useShopFormResult();
  if (danger) {
    return (
      <button type="submit" {...rest} disabled={rest.disabled || pending} className={cn("btn btn-flag btn-lg", className)}>
        {pending && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />}
        {children}
      </button>
    );
  }
  return (
    <SubmitButton busy={pending} className={className} {...rest}>
      {children}
    </SubmitButton>
  );
}
