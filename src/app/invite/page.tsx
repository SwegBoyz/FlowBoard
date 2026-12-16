import { JoinBoard } from "@/features/membership/join";
import { auth } from "@/auth";
export default async function InvitePage() {
  return (
    <main className="mx-auto mt-16 grid max-w-md gap-4 rounded-xl border bg-card p-6">
      <h1 className="text-xl font-semibold">Board invitation</h1>
      <JoinBoard email={(await auth())?.user?.email ?? null} />
    </main>
  );
}
