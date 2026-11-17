import { Welcome } from "@/components/rider/RiderPages";

export default async function Page({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  return <Welcome deleted={deleted === "1"} />;
}
