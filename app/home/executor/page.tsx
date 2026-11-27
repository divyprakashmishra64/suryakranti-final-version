import { redirect } from "next/navigation";
import { ExecutorHome } from "@/components/dashboard/ExecutorHome";
import { hasShowcaseStaffSession, hostedIdentity } from "@/lib/services/hosted-supabase";

export default async function Page() {
  const identity = await hostedIdentity();
  if (identity?.executor) return <ExecutorHome hosted />;
  if (await hasShowcaseStaffSession()) return <ExecutorHome hosted={false} />;
  redirect("/auth?role=executor");
}
