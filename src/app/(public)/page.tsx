import type { Viewport } from "next";

import { LandingContent } from "@/components/landing/landing-content";

// The browser's own bar continues the burgundy first screen.
export const viewport: Viewport = { themeColor: "#7A1F2E" };

// The page itself is a thin shell: the landing content renders in the browser so the language
// can change instantly (components/landing/landing-content.tsx).
export default function LandingPage() {
  return <LandingContent />;
}
