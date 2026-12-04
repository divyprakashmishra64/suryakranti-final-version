import { headers } from "next/headers";

export async function showcaseEntry() {
  const configured = process.env.SURYAKRANTI_DEMO_ORIGIN;
  if (!configured) return;

  try {
    const demo = new URL(configured);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(demo.hostname);
    if (demo.username || demo.password || (demo.protocol !== "https:" && !(loopback && demo.protocol === "http:"))) return;

    const host = (await headers()).get("host");
    // Browser cookies are scoped by hostname. A separate port alone does not isolate the sessions.
    if (!host || new URL(`https://${host}`).hostname === demo.hostname) return;
    return new URL("/auth?demo=1", demo.origin).href;
  } catch { return undefined; }
}
