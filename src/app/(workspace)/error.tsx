"use client";
import { Button } from "@/components/ui/button";
import Link from "next/link";
export default function ErrorBoundary({
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  return (
    <section className="mx-auto max-w-lg p-6 sm:p-10">
      <div className="surface p-6">
        <h1 className="page-heading">Workspace unavailable</h1>
        <p role="alert" className="my-4 text-sm text-muted-foreground">
          Check your connection and try loading this view again.
        </p>
        <div className="flex items-center gap-4">
          <Button onClick={retry}>Try again</Button>
          <Link className="text-sm underline" href="/">
            Project boards
          </Link>
        </div>
      </div>
    </section>
  );
}
