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
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-sm rounded-xl border bg-card p-7 shadow-xs">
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
    </main>
  );
}
