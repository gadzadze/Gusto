import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { sentryIngestOrigin } from "./src/lib/sentry-dsn";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Content-Security-Policy: this app, Supabase (product images are served from
// its public Storage bucket), Sentry (browser error reports go to the DSN's
// ingest origin) and the fonts (next/font self-hosts them, so 'self' covers them). 'unsafe-inline' is needed for the inline scripts and
// styles Next.js emits; per-request nonces would force every page to render
// dynamically, which Cache Components is there to avoid. 'unsafe-eval' is
// development only (React's debugging features).
function contentSecurityPolicy(): string {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let supabaseOrigin = "";
  try {
    supabaseOrigin = supabase ? new URL(supabase).origin : "";
  } catch {
    supabaseOrigin = "";
  }
  const sentryOrigin = sentryIngestOrigin();
  const dev = process.env.NODE_ENV !== "production";
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    "worker-src": ["'self'", "blob:"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...(supabaseOrigin ? [supabaseOrigin] : [])],
    "font-src": ["'self'", "data:"],
    // The voice test page plays back the recording it just made, a local blob (no media-src meant it fell back to 'self' and failed).
    "media-src": ["'self'", "blob:"],
    "connect-src": [
      "'self'",
      ...(supabaseOrigin ? [supabaseOrigin] : []),
      ...(sentryOrigin ? [sentryOrigin] : []),
      // The live voice test page (admin only) talks to Google's live audio endpoint with a one-use token from the server.
      "wss://generativelanguage.googleapis.com",
      ...(dev ? ["ws:", "wss:"] : []),
    ],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "object-src": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Going back to a page seen in the last 30 s shows it at once instead of waiting for the server again. Every page
    // renders per request (the language is a cookie), so without this each sidebar click is a full round trip. Mutating
    // Server Actions call refresh(), which clears this cache, so a change a person just made is never hidden by it.
    staleTimes: { dynamic: 30 },
    serverActions: {
      // Product image uploads (max 4 MB, see server/storage/images.ts) plus
      // multipart overhead. Vercel caps function request bodies at 4.5 MB.
      bodySizeLimit: "4.4mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy() },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Source maps are uploaded (so production stack traces are readable) only when
// SENTRY_AUTH_TOKEN is set, which keeps `npm run build` working with no
// environment, as CI requires. Telemetry to Sentry about the build is off.
export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  // Features that are not used: smaller browser bundle.
  bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true, excludeReplayShadowDom: true },
});
