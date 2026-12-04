import { z } from "zod";
import { listVerifiedAuditsForExport, type CarbonAudit } from "@/lib/services/carbon-audit-store";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget } from "@/lib/services/server-request";

const exportQuery = z.object({ format: z.enum(["json", "csv"]), from: z.iso.date().optional(), through: z.iso.date().optional() });
const exportsPerMinute = minuteBudget(4, 40);
const maxRows = 2000;

function csvField(value: number | string) {
  const text = String(value);
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const identity = await hostedIdentity();
  if (!identity || identity.executor) return apiError(401);
  const params = new URL(request.url).searchParams;
  const query = exportQuery.safeParse({ format: params.get("format"), from: params.get("from") ?? undefined, through: params.get("through") ?? undefined });
  if (!query.success) return apiError(400);
  const { format, from, through } = query.data;
  if (from && through && from > through) return apiError(400);
  if (!exportsPerMinute(identity.user.id)) return apiError(429);

  const now = Date.now();
  const before = new Date(Math.min(now, through ? Date.parse(`${through}T23:59:59.999+05:30`) : now)).toISOString();
  const after = from ? new Date(`${from}T00:00:00+05:30`).toISOString() : undefined;
  try {
    const receipts: CarbonAudit[] = [];
    for (let offset = 0; offset <= maxRows; offset += 100) {
      const page = await listVerifiedAuditsForExport(identity, offset, before, after);
      if (receipts.length + page.length > maxRows) return apiError(413);
      receipts.push(...page);
      if (page.length < 100) break;
    }

    const body = format === "json" ? JSON.stringify({ generatedAt: new Date(now).toISOString(), receipts }, null, 2)
      : ["auditId,recordedAt,distanceKm,netKg,greenPoints,methodology", ...receipts.map((row) => [
        row.auditId, row.createdAt, row.distanceKm, row.netKg, row.greenPoints, row.methodology,
      ].map(csvField).join(","))].join("\r\n");
    return new Response(body, { headers: {
      "Cache-Control": "no-store", "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="suryakranti-verified-trips.${format}"`,
    } });
  } catch { return apiError(503); }
}
