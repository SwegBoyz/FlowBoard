import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/features/auth/form";
import { logout } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return (
    <div className="mx-auto max-w-xl p-6 sm:p-10">
      <h1 className="page-heading">Account</h1>
      <section className="my-6 surface p-5 sm:p-6">
        <h2 className="font-semibold">{session.user.name}</h2>
        <p className="mb-4 break-all text-sm text-muted-foreground">
          {session.user.email}
        </p>
        <form action={logout}>
          <Button type="submit" variant="ghost">
            Sign out
          </Button>
        </form>
      </section>
      <section className="surface p-5 sm:p-6">
        <h2 className="mb-4 font-semibold">Change password</h2>
        <AuthForm mode="change" />
      </section>
    </div>
  );
}
