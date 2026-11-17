import type { ReactNode } from "react";

export function StatCard({ label, value, icon, detail }: {
  label: string; value: string | number; icon: ReactNode; detail?: string;
}) {
  return <div className="stat-card">
    <div className="stat-icon">{icon}</div>
    <div><p className="stat-label">{label}</p><p className="stat-value">{value}</p>
      {detail && <p className="muted">{detail}</p>}</div>
  </div>;
}
