"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { LandingNav } from "./nav";
import { landingFont } from "./landing-font";
import { Reveal } from "./reveal";
import "./landing.css";

// The whole landing page renders in the browser (after the server's first paint), so the language
// switch swaps every text at once without asking the server. "Sign in" goes through /start,
// which sends signed-in users straight to their dashboard. The screens are real screenshots of the
// app with fictional data (public/landing/<language>/), and the page says so; retake them when
// those screens change.

/** Pixel sizes of the screenshots (the same in both languages). */
const SCREENS = { review: 1074, import: 1092, prices: 954, catalog: 740 } as const;

function Screen({ name, alt, priority = false }: { name: keyof typeof SCREENS; alt: string; priority?: boolean }) {
  const language = useLocale() === "en" ? "en" : "ka";
  return (
    <div className="screen">
      <Image src={`/landing/${language}/${name}.webp`} alt={alt} width={780} height={SCREENS[name]} priority={priority} unoptimized />
    </div>
  );
}

/** `contact`: the address from LEGAL_CONTACT_EMAIL (read on the server), offered to buyers who have no invitation yet. */
export function LandingContent({ contact = null }: { contact?: string | null }) {
  const t = useTranslations("landing");
  const steps = [
    { key: "a", screen: "import" },
    { key: "b", screen: "prices" },
    { key: "c", screen: "catalog" },
  ] as const;

  return (
    <div className={`lp ${landingFont.variable}`}>
      <LandingNav />

      <main id="top">
        <section className="hero">
          <div className="wrap">
            <div className="hero-head arrive">
              <h1 className="h1">{t("hero.title")}</h1>
              <div>
                <p className="lead">{t("hero.body")}</p>
                <Link className="btn go" href="/suppliers">
                  {t("hero.cta")}
                </Link>
              </div>
            </div>

            {/* The same order twice: as it arrives today, and as it arrives in 202. */}
            <div className="compare arrive a2" id="product">
              <div className="side">
                <p className="side-name">{t("compare.now")}</p>
                <ul className="chat">
                  <li>{t("compare.m1")}</li>
                  <li className="mine">{t("compare.m2")}</li>
                  <li>{t("compare.m3")}</li>
                  <li>{t("compare.m4")}</li>
                  <li className="missed">{t("compare.missed")}</li>
                  <li>{t("compare.m5")}</li>
                </ul>
              </div>
              <span className="arrow" aria-hidden />
              <div className="side">
                <p className="side-name us">{t("compare.withUs")}</p>
                <Screen name="review" alt={t("compare.reviewAlt")} priority />
              </div>
            </div>
            <p className="note">{t("compare.note")}</p>
          </div>
        </section>

        <section className="section" id="suppliers">
          <div className="wrap">
            <Reveal>
              <h2 className="h2">{t("start.title")}</h2>
            </Reveal>
            {steps.map((step) => (
              <Reveal key={step.key} className="step">
                <div>
                  <h3 className="h3">{t(`start.${step.key}Title`)}</h3>
                  <p className="body">{t(`start.${step.key}Body`)}</p>
                </div>
                <Screen name={step.screen} alt={t(`start.${step.key}Alt`)} />
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section" id="join">
          <div className="wrap">
            <Reveal className="end">
              <div>
                <h2 className="h2">{t("end.title")}</h2>
                <p>{t("end.body")}</p>
              </div>
              <Link className="btn light" href="/suppliers">
                {t("end.cta")}
              </Link>
            </Reveal>
            <p className="buyer">
              {t("end.buyer")}
              {contact ? <a href={`mailto:${contact}`}>{t("end.contact")}</a> : null}
            </p>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <Image src="/brand/202-wordmark.svg" alt="202" width={50} height={22} unoptimized />
          <nav className="foot-links" aria-label={t("nav.aria")}>
            <Link href="/terms">{t("legalTerms")}</Link>
            <Link href="/privacy">{t("legalPrivacy")}</Link>
          </nav>
          <span>{t("footer")}</span>
        </div>
      </footer>
    </div>
  );
}
