import Link from "next/link";
export default function NotFound() {
  return (
    <section className="mx-auto max-w-lg p-6 sm:p-10">
      <div className="surface p-6">
        <h1 className="page-heading">Page unavailable</h1>
        <p className="my-4 text-sm text-muted-foreground">
          This item may have moved, or your account may lack access.
        </p>
        <Link className="text-sm font-medium text-primary underline" href="/">
          Return to project boards
        </Link>
      </div>
    </section>
  );
}
