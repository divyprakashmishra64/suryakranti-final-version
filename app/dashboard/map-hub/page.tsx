import type { Metadata } from "next";
import MapHub from "../map-hub";

export const metadata: Metadata = { title: "Live Map & Heritage Discovery | Suryakranti" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ view?: string | string[]; place?: string | string[] }>;
}) {
  const { view, place } = await searchParams;
  const section = view === "transit" || view === "heritage" ? view : "overview";
  return <MapHub view={section} placeId={section === "transit" && typeof place === "string" ? place : undefined} />;
}
