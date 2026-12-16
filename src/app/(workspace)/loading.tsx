export default function Loading() {
  return (
    <section role="status" className="mx-auto max-w-7xl space-y-5 p-5 sm:p-9">
      <span className="sr-only">Loading workspace…</span>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-7 w-44 rounded bg-muted" />
        <div className="h-10 rounded border bg-card" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface h-36 p-4">
              <div className="h-7 w-7 rounded bg-muted" />
              <div className="mt-6 h-3 w-2/3 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
