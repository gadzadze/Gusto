"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocaleSwitch } from "@/components/locale-switch";
import { landingFont } from "./landing-font";
import { PhoneFrame } from "./phone-frame";
import { Screen } from "./screen";
import { Workflow } from "./workflow";
import "./landing.css";

// The whole landing page renders in the browser (after the server's first paint), so the language
// switch swaps every text and screen at once without asking the server. "Sign in" goes through /start,
// which sends signed-in users straight to their dashboard. The screens are the real app with made-up
// businesses and prices; the footer says so.

export function LandingContent() {
  const t = useTranslations("landing");
  const nowrap = { nw: (chunks: ReactNode) => <span className="nw">{chunks}</span> };

  const supplierSteps = ([1, 2, 3, 4] as const).map((n) => {
    const alt = t(`suppliers.s${n}Alt`);
    return {
      title: t(`suppliers.s${n}Title`),
      body: t(`suppliers.s${n}Body`),
      screen: (
        <>
          <Screen name={`supplier-${n}`} size="desktop" alt={alt} className="desk" />
          <PhoneFrame dimmed={n === 3}>
            <Screen name={`supplier-phone-${n}`} size="phone" alt={alt} />
          </PhoneFrame>
        </>
      ),
    };
  });
  const buyerSteps = ([1, 2, 3, 4] as const).map((n) => ({
    title: t(`buyers.s${n}Title`),
    body: t(`buyers.s${n}Body`),
    screen: (
      <PhoneFrame>
        <Screen name={`buyer-${n}`} size="phone" alt={t(`buyers.s${n}Alt`)} />
      </PhoneFrame>
    ),
  }));

  return (
    <div className={`lp ${landingFont.variable}`}>
      <header className="wrap top">
        <Link href="/" aria-label="202">
          <Image src="/brand/202-wordmark.svg" alt="" width={59} height={26} priority unoptimized />
        </Link>
        <LocaleSwitch variant="landing" />
        <Link href="/start" className="sign-in">
          {t("nav.signIn")}
        </Link>
      </header>

      <main>
        <section className="wrap hero">
          <div>
            <h1>{t("hero.title")}</h1>
            <p className="sub">{t("hero.body")}</p>
            <Link className="btn" href="/suppliers">
              {t("hero.cta")}
            </Link>
            <p className="free">{t("hero.free")}</p>
          </div>
          <div className="compare">
            <div>
              <h2 className="before">{t("compare.before")}</h2>
              <div className="chat">
                <p>{t("compare.m1")}</p>
                <p className="me">{t("compare.m2")}</p>
                <p>{t("compare.m3")}</p>
                <p>{t("compare.m4")}</p>
                <p className="missed">{t("compare.m5")}</p>
                <p>{t("compare.m6")}</p>
              </div>
            </div>
            <div>
              <h2>{t("compare.after")}</h2>
              <div className="order">
                <Screen name="order" size="order" alt={t("compare.orderAlt")} eager />
              </div>
            </div>
          </div>
        </section>

        <div className="wrap">
          <section>
            <div className="stage">
              <Screen name="dashboard" size="dashboard" alt={t("stage.dashboardAlt")} />
              <PhoneFrame>
                <Screen name="cart" size="phone" alt={t("stage.cartAlt")} />
              </PhoneFrame>
            </div>
            <div className="captions">
              {([1, 2, 3] as const).map((n) => (
                <div key={n}>
                  <h2>{t(`stage.c${n}Title`)}</h2>
                  <p>{t(`stage.c${n}Body`)}</p>
                </div>
              ))}
            </div>
          </section>

          <Workflow id="suppliers" kind="supplier" title={t("suppliers.title")} body={t("suppliers.body")} steps={supplierSteps} />
          <Workflow id="buyers" kind="buyer" title={t("buyers.title")} body={t("buyers.body")} steps={buyerSteps} />

          <section className="invite" id="invite">
            <div className="head">
              <h2>{t("invite.title")}</h2>
              <p>{t("invite.body")}</p>
            </div>
            <div className="sides">
              <InviteSide
                title={t("invite.supplierTitle")}
                steps={[t.rich("invite.supplier1", nowrap), t.rich("invite.supplier2", nowrap)]}
                screen={<Screen name="invite-buyer" size="phone" alt={t("invite.supplierAlt")} />}
              />
              <svg className="swap" viewBox="0 0 24 24" aria-hidden>
                <path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
              </svg>
              <InviteSide
                title={t("invite.buyerTitle")}
                steps={[t("invite.buyer1"), t("invite.buyer2")]}
                screen={<Screen name="invite-supplier" size="phone" alt={t("invite.buyerAlt")} />}
              />
            </div>
          </section>

          <section className="verify" id="verify">
            <div>
              <h2>{t("verify.title")}</h2>
              <p>{t("verify.body")}</p>
            </div>
            <div>
              <Screen name="verified" size="verified" alt={t("verify.alt")} className="wide" />
              <Screen name="verified-phone" size="verified" alt={t("verify.alt")} className="narrow" />
            </div>
          </section>

          <section className="join" id="join">
            <div>
              <h2>{t("close.title")}</h2>
              <p>{t("close.body")}</p>
            </div>
            <Link className="btn" href="/suppliers">
              {t("hero.cta")}
            </Link>
          </section>
        </div>
      </main>

      <footer className="wrap foot">
        <span>{t("footer.note")}</span>
        <Link href="/terms">{t("footer.terms")}</Link>
        <Link href="/privacy">{t("footer.privacy")}</Link>
      </footer>
    </div>
  );
}

function InviteSide({ title, steps, screen }: { title: string; steps: ReactNode[]; screen: ReactNode }) {
  return (
    <div className="side">
      <h3>{title}</h3>
      <ol>
        {steps.map((step, i) => (
          <li key={i}>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="crop">
        <PhoneFrame>{screen}</PhoneFrame>
      </div>
    </div>
  );
}
