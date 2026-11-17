import Link from "next/link";
import { ChevronRight, TrainFront } from "lucide-react";

export function TravelCard({ href, route, date, status, points }: {
  href: string; route: string; date: string; status: string; points: string;
}) {
  return <Link href={href} className="travel-card">
    <TrainFront aria-hidden="true" />
    <div className="travel-detail"><strong>{route}</strong><span>{date}</span>
      <span className="tag">{status}</span></div>
    <span className="travel-points">{points}</span>
    <ChevronRight aria-hidden="true" />
  </Link>;
}
