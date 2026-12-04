import type { NextConfig } from "next";

const mappls = process.env.NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN ? " https://*.mappls.com https://*.mapmyindia.com" : "";
const dev = process.env.NODE_ENV === "development";
const policy = [
  "default-src 'self'",
  // Next prerenders inline bootstrap scripts for the credential-free offline shell.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}${mappls}`,
  "script-src-attr 'none'",
  `style-src 'self' 'unsafe-inline'${mappls}`,
  `img-src 'self' data: blob: https://tile.openstreetmap.org https://basemaps.cartocdn.com${mappls}`,
  `connect-src 'self' https://router.project-osrm.org${mappls}`,
  `font-src 'self' data:${mappls}`,
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: policy },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()" },
    ] }, {
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    }];
  },
};

export default config;
