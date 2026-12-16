"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
export function JoinBoard({ email }: { email: string | null }) {
  const [pending, start] = useTransition(),
    [error, setError] = useState("");
  const router = useRouter();
  return (
    <>
      {email ? (
        <p className="text-sm">Signed in as {email}.</p>
      ) : (
        <p className="text-sm">
          Use the invited email to{" "}
          <a
            className="underline"
            href="/login"
            target="_blank"
            rel="noreferrer"
          >
            sign in
          </a>{" "}
          or{" "}
          <a
            className="underline"
            href="/register"
            target="_blank"
            rel="noreferrer"
          >
            create an account
          </a>
          , then return here to accept.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError("");
            try {
              const res = await fetch("/api/invitations/accept", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: window.location.hash.slice(1) }),
              });
              const result = await res.json();
              if (!res.ok) {
                setError(result.error);
                return;
              }
              router.replace("/boards/" + encodeURIComponent(result.boardId));
              router.refresh();
            } catch {
              setError(
                "Could not confirm acceptance. Open your dashboard or try again.",
              );
            }
          })
        }
      >
        {pending ? "Joining…" : "Accept invitation"}
      </Button>
    </>
  );
}
