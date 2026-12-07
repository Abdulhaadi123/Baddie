"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field } from "@/components/ui/Form";

/** A password input with a show / hide eye. */
export function PasswordField({ label = "Password", ...rest }: { label?: string; error?: string; hint?: string; optional?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      {...rest}
      label={label}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          aria-label={shown ? "Hide password" : "Show password"}
          className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-fg/[0.07] hover:text-fg"
        >
          {shown ? <EyeOff className="h-[1.05rem] w-[1.05rem]" aria-hidden="true" /> : <Eye className="h-[1.05rem] w-[1.05rem]" aria-hidden="true" />}
        </button>
      }
    />
  );
}

/** A three-step meter that nudges toward a longer, mixed password. It is a hint, not a rule: only the length is enforced. */
export function PasswordMeter({ value }: { value: string }) {
  if (!value) return null;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length;
  const score = value.length < 8 ? 0 : value.length >= 12 && variety >= 3 ? 3 : variety >= 2 ? 2 : 1;
  const label = ["Too short", "Okay", "Good", "Strong"][score];
  return (
    <div className="-mt-2 flex items-center gap-3" aria-live="polite">
      <span className="flex flex-1 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors ${score >= n ? (score === 3 ? "bg-ok" : score === 2 ? "bg-brass" : "bg-flag") : "bg-fg/10"}`} />
        ))}
      </span>
      <span className="micro w-16 text-right">{label}</span>
    </div>
  );
}
