import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

export async function GET() {
  // Some hosts inline NEXT_DEPLOYMENT_ID as false when skew protection is off.
  const deployment = [process.env.SURYAKRANTI_BUILD_ID, process.env.NEXT_DEPLOYMENT_ID]
    .find((value) => typeof value === "string" && value.trim())?.trim();
  const build = deployment || await readFile(join(process.cwd(), ".next", "BUILD_ID"), "utf8")
    .then((value) => value.trim(), () => undefined);
  if (!build) return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });

  return new Response(`self.SURYAKRANTI_BUILD_ID = ${JSON.stringify(build)};\n`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" },
  });
}
