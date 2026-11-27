import { TripDetail } from "@/components/rider/TripFlow";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TripDetail id={(await params).id} />;
}
