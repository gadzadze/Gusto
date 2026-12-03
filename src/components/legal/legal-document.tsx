import { intlLocaleFor, type Locale } from "@/i18n/locales";
import en from "../../../messages/en.json";
import ka from "../../../messages/ka.json";
import { LEGAL_UPDATED, legalOperator } from "@/lib/legal";
import { voiceOrderEnabled } from "@/server/voice/config";
import { LegalView } from "./legal-view";

/** The privacy item about Google (Gemini) is printed only where the AI assistant is on: the client edition never sends voice or text there. */
export function forEdition<T extends { privacy: { sections: { items?: string[] }[] } }>(legal: T, voiceOn: boolean): T {
  if (voiceOn) return legal;
  const sections = legal.privacy.sections.map((section) => ({
    ...section,
    items: section.items?.filter((item) => !/^Google(-ს)? \(Gemini\)/.test(item)),
  }));
  return { ...legal, privacy: { ...legal.privacy, sections } };
}

/** The terms and the privacy policy: the server supplies the dates and the operator block, the browser the text. */
export function LegalDocument({ doc }: { doc: "terms" | "privacy" }) {
  const date = (locale: Locale) =>
    new Intl.DateTimeFormat(intlLocaleFor(locale), { dateStyle: "long", timeZone: "Asia/Tbilisi" }).format(
      new Date(`${LEGAL_UPDATED}T12:00:00Z`),
    );
  const kaDate = date("ka");
  const enDate = date("en");
  const operator = legalOperator();
  const voiceOn = voiceOrderEnabled();
  return <LegalView doc={doc} operator={operator} updatedBy={{ ka: kaDate, en: enDate }} texts={{ ka: forEdition(ka.legal, voiceOn), en: forEdition(en.legal, voiceOn) }} />;
}
