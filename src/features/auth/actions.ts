"use server";
import { registrationDiagnostic } from "@/server/services/auth-diagnostics";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { auth, signIn, signOut } from "@/auth";
import { getDatabase } from "@/server/db/client";
import {
  allowAttempt,
  hashPassword,
  verifyPassword,
} from "@/server/db/credentials";
import {
  credentials,
  passwordChange,
  registration,
} from "@/server/validation/auth";

export async function login(_: string, form: FormData) {
  const data = credentials.safeParse(Object.fromEntries(form));
  if (!data.success) return "Enter a valid email and password.";
  try {
    await signIn("credentials", { ...data.data, redirect: false });
  } catch (error) {
    return error instanceof AuthError && error.type === "CredentialsSignin"
      ? "Invalid email or password. After repeated attempts, try again in 15 minutes."
      : "Sign-in is temporarily unavailable.";
  }
  redirect("/");
}
export async function register(_: string, form: FormData) {
  const data = registration.safeParse(Object.fromEntries(form));
  if (!data.success)
    return "Enter a name, a valid email, and a password of 12 to 128 characters.";
  const { name, email, password } = data.data;
  let step: "rate-limit" | "password-hash" | "create-user" = "rate-limit";
  try {
    if (!(await allowAttempt("register", email, 5)))
      return "Try again in 15 minutes.";
    step = "password-hash";
    const passwordHash = await hashPassword(password);
    step = "create-user";
    await getDatabase().user.createMany({
      data: [{ name, email, passwordHash }],
      skipDuplicates: true,
    });
  } catch (error) {
    console.error("[auth]", registrationDiagnostic(step, error));
    return "Registration is temporarily unavailable.";
  }
  redirect("/login?registered=1");
}
export async function changePassword(_: string, form: FormData) {
  const id = (await auth())?.user?.id;
  if (!id) redirect("/login");
  const data = passwordChange.safeParse(Object.fromEntries(form));
  if (!data.success)
    return "Enter your current password and a new password of 12 to 128 characters.";
  try {
    if (!(await allowAttempt("change", id, 10)))
      return "Try again in 15 minutes.";
    const db = getDatabase();
    const user = await db.user.findUnique({
      where: { id },
      select: { passwordHash: true },
    });
    if (
      !user?.passwordHash ||
      !(await verifyPassword(data.data.currentPassword, user.passwordHash))
    )
      return "Current password is incorrect.";
    if (data.data.currentPassword === data.data.password)
      return "Choose a different new password.";
    const updated = await db.user.updateMany({
      where: { id, passwordHash: user.passwordHash },
      data: {
        passwordHash: await hashPassword(data.data.password),
        sessionVersion: { increment: 1 },
      },
    });
    if (!updated.count) return "Your credentials changed. Sign in again.";
  } catch {
    return "Password change is temporarily unavailable.";
  }
  await signOut({ redirect: false });
  redirect("/login?changed=1");
}
export async function logout() {
  await signOut({ redirect: false });
  redirect("/login");
}
