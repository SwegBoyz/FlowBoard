const colors = [
  "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
];
export function MemberAvatar({
  person,
  small = false,
}: {
  person: { id: string; name: string | null; email?: string | null } | null;
  small?: boolean;
}) {
  const label =
    person?.name ||
    person?.email ||
    (person ? "Board member" : "Former member");
  const initials = label
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
  const color = Array.from(person?.id ?? "").reduce(
    (n, c) => (n + c.charCodeAt(0)) % colors.length,
    0,
  );
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ring-2 ring-card ${small ? "size-6 text-[10px]" : "size-9 text-xs"} ${colors[color]}`}
    >
      {initials}
    </span>
  );
}
