import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { dashboardBoards } from "@/server/db/board-management";
import { Dashboard } from "@/features/dashboard/dashboard";
export default async function HomePage() {
  const id = (await auth())?.user?.id;
  if (!id) redirect("/login");
  return <Dashboard boards={await dashboardBoards(id)} />;
}
