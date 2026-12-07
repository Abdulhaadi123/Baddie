"use client";

import type { ReactNode } from "react";
import { TLink } from "@/components/shell/Transition";
import { cn } from "@/lib/cn";

type Variant = "solid" | "flag" | "ghost";
type Size = "sm" | "md" | "lg";

interface BaseProps {
  variant?: Variant;
  size?: Size;
  /** trailing icon, nudged on hover */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
  "data-cursor"?: string;
  "aria-label"?: string;
}

type ButtonProps =
  | (BaseProps & { href: string; onClick?: never; type?: never; disabled?: never; busy?: never })
  | (BaseProps & { href?: undefined; onClick?: () => void; type?: "button" | "submit"; disabled?: boolean; busy?: boolean });

export const buttonClass = (variant: Variant = "solid", size: Size = "md", extra?: string) =>
  cn("btn", `btn-${variant}`, size === "sm" && "btn-sm", size === "lg" && "btn-lg", extra);

/**
 * The BADDIE button: a rounded pill whose colour wipes up from below on hover.
 * Pass `href` for a link (page transition included) or `onClick` for an action.
 */
export function Button(props: ButtonProps) {
  const { variant = "solid", size = "md", icon, className, children } = props;
  const classes = buttonClass(variant, size, className);
  const inner = (
    <>
      <span>{children}</span>
      {icon && <span className="transition-transform duration-500 [transition-timing-function:var(--ease-out-expo)] group-hover/btn:translate-x-1">{icon}</span>}
    </>
  );
  if (props.href !== undefined) {
    return (
      <TLink href={props.href} className={cn(classes, "group/btn")} data-cursor={props["data-cursor"]} aria-label={props["aria-label"]}>
        {inner}
      </TLink>
    );
  }
  return (
    <button
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled || props.busy}
      aria-busy={props.busy || undefined}
      className={cn(classes, "group/btn")}
      data-cursor={props["data-cursor"]}
      aria-label={props["aria-label"]}
    >
      {props.busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />}
      {inner}
    </button>
  );
}
