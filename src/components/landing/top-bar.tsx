"use client";

import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { LocaleSwitch } from "@/components/locale-switch";

/** Logo, links to the page's sections, language and sign-in. On narrow screens the section links open from a menu button. */
export function TopBar() {
  const t = useTranslations("landing");
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const sections = [
    { href: "#suppliers", label: t("suppliers.title") },
    { href: "#buyers", label: t("buyers.title") },
    { href: "#invite", label: t("nav.invite") },
    { href: "#verify", label: t("nav.verify") },
  ];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <header ref={bar} className="wrap top">
      <Link href="/" aria-label="202">
        <Image src="/brand/202-wordmark.svg" alt="" width={59} height={26} priority unoptimized />
      </Link>
      <nav id="landing-sections" className={open ? "sections open" : "sections"} aria-label={t("nav.aria")}>
        {sections.map((section) => (
          <a key={section.href} href={section.href} onClick={() => setOpen(false)}>
            {section.label}
          </a>
        ))}
      </nav>
      <div className="actions">
        <LocaleSwitch variant="landing" />
        <Link href="/start" className="btn sign-in">
          {t("nav.signIn")}
        </Link>
        <button ref={button} type="button" className="menu" aria-label={t("nav.menu")} aria-expanded={open} aria-controls="landing-sections" onClick={() => setOpen((was) => !was)}>
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </div>
    </header>
  );
}
