import type { NextConfig } from "next";

// Basic response headers for every route. No Content-Security-Policy and no HSTS on purpose:
// both need testing against the deployed host first.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  /* config options here */
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Next.js checks every page for "instant navigation" and shows an error panel for each one it cannot render.
  // Our screens wait for the browser's saved sign-in, so the panel covered every page, the sign-in form included.
  // 'manual-warning' keeps the check only for a segment that asks for it with `export const instant`.
  experimental: {
    instantInsights: {
      validationLevel: "manual-warning",
    },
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

export default nextConfig;
