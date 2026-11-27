import { notFound } from "next/navigation";
import { AdminAudit, AdminDecision, AdminExport, AdminFrame, AdminOverview, AdminQueue, AdminSettings, AdminSignIn } from "@/components/admin/AdminFlow";

export default async function Page({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params;
  if (view.length === 1 && view[0] === "sign-in") return <AdminSignIn />;
  if (view.length === 2 && (view[0] === "queue" || view[0] === "review")) return <AdminFrame><AdminDecision id={view[1]} /></AdminFrame>;
  if (view.length > 1) notFound();
  switch (view[0]) {
    case undefined: return <AdminFrame><AdminOverview /></AdminFrame>;
    case "queue":
    case "review": return <AdminFrame><AdminQueue /></AdminFrame>;
    case "audit": return <AdminFrame><AdminAudit /></AdminFrame>;
    case "export": return <AdminFrame><AdminExport /></AdminFrame>;
    case "settings": return <AdminFrame><AdminSettings /></AdminFrame>;
    default: notFound();
  }
}
