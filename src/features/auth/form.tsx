"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { login, register, changePassword } from "./actions";
export function AuthForm({ mode }: { mode: "login" | "register" | "change" }) {
  const [message, action, pending] = useActionState(
    { login, register, change: changePassword }[mode],
    "",
  );
  const isNew = mode === "register";
  const changing = mode === "change";
  const field =
    "mt-1.5 h-10 w-full rounded-md border bg-background px-3 outline-ring";
  return (
    <form action={action} className="grid gap-4 text-sm">
      {isNew && (
        <label>
          Name
          <input
            className={field}
            required
            maxLength={80}
            name="name"
            autoComplete="name"
          />
        </label>
      )}
      {changing ? (
        <label>
          Current password
          <input
            className={field}
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
      ) : (
        <label>
          Email
          <input
            className={field}
            required
            type="email"
            maxLength={254}
            name="email"
            autoComplete="email"
          />
        </label>
      )}
      <label>
        {changing ? "New password" : "Password"}
        <input
          className={field}
          required
          type="password"
          name="password"
          minLength={mode === "login" ? 1 : 12}
          maxLength={128}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
        {mode !== "login" && (
          <span className="mt-1 block text-xs text-muted-foreground">
            Use 12 to 128 characters.
          </span>
        )}
      </label>
      {message && (
        <p role="alert" className="text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending
          ? "Please wait…"
          : changing
            ? "Change password"
            : isNew
              ? "Create account"
              : "Sign in"}
      </Button>
      {!changing && (
        <Link
          className="text-center text-primary underline-offset-4 hover:underline"
          href={isNew ? "/login" : "/register"}
        >
          {isNew ? "Already registered? Sign in" : "Create an account"}
        </Link>
      )}
    </form>
  );
}
