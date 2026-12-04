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
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const only = React.Children.count(children) === 1 ? React.Children.toArray(children)[0] : null;
  const type = React.isValidElement(only) ? only.type : null;
  const isText = type === Input || type === Textarea;
  const isSelect = type === Select;
  const floating = isText || isSelect;

  let control = children;
  if (floating && React.isValidElement<{ placeholder?: string; className?: string }>(only)) {
    // A real placeholder (an example) only shows once the title has floated away from it.
    control = React.cloneElement(only, {
      placeholder: only.props.placeholder || " ",
      className: cn(
        "min-h-14 pt-6 pb-1.5 placeholder:text-transparent focus:placeholder:text-muted-foreground",
        isText && type === Textarea && "min-h-24",
        isSelect && "pt-6",
        only.props.className,
      ),
    });
  }

  const hintText = [optional ? t("onboarding.optional") : null, hint].filter(Boolean).join(" · ");
  const describedByHint = Boolean(hintText) && !error;

  return (
    <div className="group/field">
      {floating ? (
        <div className="group/ctl relative">
          {control}
          <Label
            htmlFor={id}
            className={cn(
              "pointer-events-none absolute left-3 right-9 top-[1.0625rem] origin-left truncate text-base font-normal leading-none text-muted-foreground transition-[top,font-size,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none sm:text-sm",
              // Floated: focused, filled, or always for a select and a date.
              "group-has-[:focus-visible]/ctl:top-2 group-has-[:focus-visible]/ctl:text-xs group-has-[:focus-visible]/ctl:font-medium group-has-[:focus-visible]/ctl:text-brand",
              "group-has-[input:not(:placeholder-shown)]/ctl:top-2 group-has-[input:not(:placeholder-shown)]/ctl:text-xs group-has-[input:not(:placeholder-shown)]/ctl:font-medium",
              "group-has-[textarea:not(:placeholder-shown)]/ctl:top-2 group-has-[textarea:not(:placeholder-shown)]/ctl:text-xs group-has-[textarea:not(:placeholder-shown)]/ctl:font-medium",
              "group-has-[[data-slot=select]]/ctl:top-2 group-has-[[data-slot=select]]/ctl:text-xs group-has-[[data-slot=select]]/ctl:font-medium",
              "group-has-[input[type=date]]/ctl:top-2 group-has-[input[type=date]]/ctl:text-xs group-has-[input[type=date]]/ctl:font-medium",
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
        <p id={`${id}-hint`} className="sr-only text-sm text-muted-foreground group-focus-within/field:not-sr-only group-focus-within/field:mt-1.5">
          {hintText}
        </p>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}
