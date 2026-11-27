import { getEnergyStations } from "@/lib/services/energy-provider";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ stations: await getEnergyStations() }, {
    headers: { "Cache-Control": "public, max-age=30, s-maxage=45" },
  });
}
