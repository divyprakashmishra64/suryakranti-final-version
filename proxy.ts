import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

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

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()");
  if (!dev && request.nextUrl.protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
