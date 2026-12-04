"use client";

import { SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * On a phone the list filters fold behind one button next to the search field, so the list starts near the top of the
 * screen. From `sm` up the children are laid out as if this wrapper were not there (`contents`), always visible.
 */
export function FilterToggle({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(count > 0);
  const id = useId();
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="relative sm:hidden"
        aria-expanded={open}
        aria-controls={id}
        aria-label={count > 0 ? `${label} (${count})` : label}
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontal />
        {count > 0 ? (
          <span aria-hidden className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[0.6875rem] font-semibold leading-4 text-brand-foreground tabular-nums">
            {count}
          </span>
        ) : null}
      </Button>
      <div id={id} className={cn("col-span-2 grid gap-2 sm:contents", !open && "max-sm:hidden")}>
        {children}
      </div>
    </>
  );
}
