import Image from "next/image";
import { Columns3 } from "lucide-react";
import { AuthForm } from "./form";
export function AuthPage({
  mode,
  notice,
}: {
  mode: "login" | "register";
  notice?: string;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-8 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-xs lg:grid-cols-2">
        <aside
          aria-hidden="true"
          className="relative hidden min-h-[36rem] bg-[#eeeae0] lg:block"
        >
          <Image
            src="/illustrations/workspace.webp"
            alt=""
            fill
            sizes="(min-width: 1024px) 480px, 1px"
            className="object-cover dark:brightness-90"
          />
        </aside>
        <section className="mx-auto grid w-full max-w-md content-center px-7 py-10 sm:px-10 lg:py-14">
          <div className="mb-7 flex items-center gap-2 font-semibold">
            <Columns3
              aria-hidden
              className="size-7 rounded-md bg-primary p-1 text-primary-foreground"
            />
            FlowBoard
          </div>
          <h1 className="mb-5 text-2xl font-semibold tracking-tight">
            {mode === "login" ? "Sign in" : "Create an account"}
          </h1>
          {notice && (
            <p role="status" className="mb-4 text-sm text-muted-foreground">
              {notice}
            </p>
          )}
          <AuthForm mode={mode} />
        </section>
      </div>
    </main>
  );
}
