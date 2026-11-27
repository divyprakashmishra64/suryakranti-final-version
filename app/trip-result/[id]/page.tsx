import { TripResult } from "@/components/rider/TripFlow";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TripResult id={(await params).id} />;
}
