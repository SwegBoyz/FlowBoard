import { AuthPage } from "@/features/auth/auth-page";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <AuthPage
      mode="login"
      notice={
        params.registered === "1"
          ? "Sign in with your account to continue."
          : params.changed === "1"
            ? "Password changed. Sign in again."
            : undefined
      }
    />
  );
}
