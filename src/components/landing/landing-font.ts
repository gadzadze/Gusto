import { Nunito } from "next/font/google";
import localFont from "next/font/local";

// The landing page only; the app keeps Inter and Noto Sans Georgian (its layouts, like the phone
// bottom bar, are measured with them). Nunito draws Latin and digits, BPG Mrgvlovani the Georgian
// letters Nunito lacks. No metric fallbacks: Next's would be a system font that has Georgian glyphs
// and would take the letters before Mrgvlovani does. License of the local file: ./fonts/README.md.
export const landingLatin = Nunito({
  variable: "--font-landing",
  subsets: ["latin"],
  adjustFontFallback: false,
});

export const landingGeorgian = localFont({
  variable: "--font-landing-ka",
  src: "./fonts/bpg-mrgvlovani.ttf",
  weight: "400",
  adjustFontFallback: false,
});
