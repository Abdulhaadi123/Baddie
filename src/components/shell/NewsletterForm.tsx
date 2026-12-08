"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

type Status = "idle" | "busy" | "done" | "error";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** One field, one button. Sign-ups are saved to the shop's list (admin panel → Newsletter). */
export function NewsletterForm({ id = "newsletter" }: { id?: string }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [trap, setTrap] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setStatus("error");
      setError("Enter a valid email address.");
      return;
    }
    setStatus("busy");
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, source: id, website: trap }) });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; errors?: { email?: string } } | null;
      if (res.ok && data?.ok) setStatus("done");
      else {
        setStatus("error");
        setError(data?.errors?.email ?? data?.error ?? "Something went wrong. Please try again.");
      }
    } catch {
      setStatus("error");
      setError("We could not reach the server. Please check your connection and try again.");
    }
  };

  if (status === "done") {
    return (
      <p role="status" className="flex items-center gap-3 rounded-full bg-fg/[0.06] px-6 py-4 text-[0.95rem]">
        <Check className="h-4 w-4 text-ok" aria-hidden="true" /> You are on the list. First access to every new flag.
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor={id} className="sr-only">
        Email address
      </label>
      <div className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-6 ring-1 ring-fg/15 transition-shadow focus-within:ring-2 focus-within:ring-fg">
        <input
          id={id}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="Your email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === "error") setStatus("idle");
          }}
          aria-invalid={status === "error" || undefined}
          aria-describedby={status === "error" ? `${id}-error` : undefined}
          className="min-w-0 flex-1 bg-transparent py-3 text-base placeholder:text-muted/70 focus:outline-none"
        />
        <button type="submit" disabled={status === "busy"} className="btn btn-solid btn-sm group shrink-0">
          {status === "busy" ? "Joining…" : "Join"}
          <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </div>
      {/* a field only bots fill in */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>
      </div>
      {status === "error" && (
        <p id={`${id}-error`} role="alert" className="field-error">
          {error}
        </p>
      )}
    </form>
  );
}
