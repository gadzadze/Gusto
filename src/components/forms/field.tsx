"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toValidationKey } from "@/lib/validation/form-errors";
import { cn } from "@/lib/utils";

/**
 * Floating label (2026-12-04): the title sits inside the empty field and moves up, smaller, when the field is focused
 * or has a value. It is still a real <label for>, so screen readers and tests find the field by it. Plain CSS (`:has`
 * and `:placeholder-shown`): an Input or Textarea that has no placeholder gets a blank one, which is what lets the
 * browser say whether the field is empty. A control that is not a plain Input, Textarea or Select (a wrapped one) keeps
 * the old layout with the title above. The hint shows below the field while it is focused; an error replaces it.
 */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  className,
  select,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  /** Set when the control is a Select passed from a Server Component (it arrives already rendered, so its type cannot be told). */
  select?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const only = React.Children.count(children) === 1 ? React.Children.toArray(children)[0] : null;
  const type = React.isValidElement(only) ? only.type : null;
  // From a Server Component the Input arrives already rendered as a plain <input>.
  const isText = type === Input || type === Textarea || type === "input" || type === "textarea";
  const isSelect = type === Select || Boolean(select);
  const floating = isText || isSelect;

  const hintText = [optional ? t("onboarding.optional") : null, hint].filter(Boolean).join(" · ");
  const describedByHint = Boolean(hintText) && !error;

  let control = children;
  if (floating && React.isValidElement<{ placeholder?: string; className?: string; "aria-describedby"?: string }>(only)) {
    // A real placeholder (an example) only shows once the title has floated away from it.
    control = React.cloneElement(only, {
      placeholder: only.props.placeholder || " ",
      "aria-describedby": only.props["aria-describedby"] ?? (error ? `${id}-error` : describedByHint ? `${id}-hint` : undefined),
      className: cn(
        only.props.className,
        "min-h-[3.25rem] pt-[1.3rem] pb-1 placeholder:text-transparent focus:placeholder:text-muted-foreground",
        (type === Textarea || type === "textarea") && "min-h-24",
      ),
    });
  }


  return (
    <div className={cn("group/field", className)}>
      {floating ? (
        <div className="group/ctl relative">
          {control}
          <Label
            htmlFor={id}
            className={cn(
              // A one-line field: the title sits on its middle. A textarea: near the top, like its first line.
              type === Textarea || type === "textarea" ? "top-[0.7rem]" : "top-[calc(50%-0.7em)]",
              "pointer-events-none absolute left-3 right-9 origin-left truncate text-base font-normal leading-[1.4] text-muted-foreground transition-[top,font-size,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none sm:text-sm",
              // Floated: focused, filled, or always for a select and a date.
              "group-has-[:focus-visible]/ctl:top-[0.225rem] group-has-[:focus-visible]/ctl:text-xs group-has-[:focus-visible]/ctl:font-medium group-has-[:focus-visible]/ctl:text-brand",
              "group-has-[input:not(:placeholder-shown)]/ctl:top-[0.225rem] group-has-[input:not(:placeholder-shown)]/ctl:text-xs group-has-[input:not(:placeholder-shown)]/ctl:font-medium",
              "group-has-[textarea:not(:placeholder-shown)]/ctl:top-[0.225rem] group-has-[textarea:not(:placeholder-shown)]/ctl:text-xs group-has-[textarea:not(:placeholder-shown)]/ctl:font-medium",
              "group-has-[[data-slot=select]]/ctl:top-[0.225rem] group-has-[[data-slot=select]]/ctl:text-xs group-has-[[data-slot=select]]/ctl:font-medium",
              "group-has-[input[type=date]]/ctl:top-[0.225rem] group-has-[input[type=date]]/ctl:text-xs group-has-[input[type=date]]/ctl:font-medium",
              error && "text-destructive group-has-[:focus-visible]/ctl:text-destructive",
            )}
          >
            {label}
          </Label>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={id}>
            {label}
            {optional ? <span className="ml-1.5 font-normal text-muted-foreground">({t("onboarding.optional")})</span> : null}
          </Label>
          {control}
        </div>
      )}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-destructive">
          {t(`validation.${toValidationKey(error)}`)}
        </p>
      ) : describedByHint ? (
        // The hint opens at once on focus and closes 300 ms after focus leaves. Without the delay, pressing a button right after
        // typing made the hint collapse between mouse-down and mouse-up, the button moved, and the click was lost.
        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] delay-300 duration-0 group-focus-within/field:grid-rows-[1fr] group-focus-within/field:delay-0">
          <p id={`${id}-hint`} className="min-h-0 overflow-hidden text-sm text-muted-foreground">
            <span className="block pt-1.5">{hintText}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}
