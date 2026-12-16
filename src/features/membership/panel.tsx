"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Button } from "@/components/ui/button";
import { can } from "./permissions";
import type { roster } from "@/server/services/membership";
type Data = Awaited<ReturnType<typeof roster>>;
const field = "rounded-md border bg-background px-3 py-2 text-sm";
export function MemberPanel({
  actor,
  boardId,
  data,
}: {
  actor: string;
  boardId: string;
  data: Data;
}) {
  const [search, setSearch] = useState("");
  const members = data.members.filter(
    ({ user }) =>
      [user.name, user.email].some((v) =>
        v?.toLowerCase().includes(search.trim().toLowerCase()),
      ) || !search.trim(),
  );
  const router = useRouter();
  const [pending, start] = useTransition(),
    [error, setError] = useState(""),
    [link, setLink] = useState(""),
    [notice, setNotice] = useState("");
  function submit(payload: Record<string, string>, confirmation?: string) {
    if (confirmation && !window.confirm(confirmation)) return;
    start(async () => {
      setError("");
      setLink("");
      setNotice("");
      try {
        const response = await fetch(
          "/api/boards/" + encodeURIComponent(boardId) + "/members",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
        const result = await response.json();
        if (!response.ok) {
          setError(result.error);
          return;
        }
        if (result.path)
          setLink(new URL(result.path, window.location.origin).href);
        setNotice(
          result.path ? "Invitation link ready." : "Membership updated.",
        );
        if (payload.op === "leave") router.replace("/");
        router.refresh();
      } catch {
        setError("Could not confirm the change. Refresh and try again.");
      }
    });
  }
  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-5">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && !pending && (
        <p role="status" className="text-sm font-medium">
          {notice}
        </p>
      )}
      {pending && (
        <p role="status" className="text-sm">
          Saving…
        </p>
      )}
      {can(data.role, "invite") && !data.archived && (
        <section className="grid gap-3 surface p-5">
          <h2 className="font-semibold">Invite a collaborator</h2>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              submit({
                op: "invite",
                email: String(f.get("email")),
                role: String(f.get("role")),
              });
            }}
          >
            <label className="grid min-w-40 flex-1 gap-1 text-sm">
              Email address
              <input
                className={field}
                type="email"
                required
                name="email"
                maxLength={254}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Access
              <select className={field} name="role" defaultValue="VIEWER">
                <option value="VIEWER">Viewer</option>
                <option value="MEMBER">Member</option>
              </select>
            </label>
            <Button type="submit">Create invitation link</Button>
          </form>
          {link && (
            <label className="grid gap-1 text-sm" role="status">
              Share this link with the invited person. It expires in seven days.
              <input
                aria-label="Invitation link"
                className={field}
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
          )}
        </section>
      )}
      <label className="grid gap-1 text-sm">
        Find a member
        <input
          type="search"
          className={field}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or email"
        />
      </label>
      <section className="divide-y surface px-5">
        {!members.length && (
          <p className="py-4 text-sm text-muted-foreground">
            No matching members.
          </p>
        )}
        {members.map(({ user, role }) => {
          const person = user.name || user.email || "Board member";
          return (
            <div
              key={user.id}
              className="flex flex-wrap items-center gap-3 py-4"
            >
              <MemberAvatar person={user} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold">
                  {person}
                  {actor === user.id ? " (you)" : ""}
                </p>
                <p className="break-all text-xs text-muted-foreground">
                  {user.email}
                </p>
              </div>
              {can(data.role, "changeRole") && actor !== user.id ? (
                <>
                  <select
                    className={field}
                    aria-label={"Role for " + person}
                    value={role}
                    onChange={(e) =>
                      submit({
                        op: "role",
                        userId: user.id,
                        role: e.target.value,
                      })
                    }
                  >
                    <option value="MEMBER">Member</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                  <details className="relative">
                    <summary className="cursor-pointer text-sm">Manage</summary>
                    <div className="grid gap-2 py-2">
                      <Button
                        variant="ghost"
                        onClick={() =>
                          submit(
                            { op: "transfer", userId: user.id },
                            "Transfer ownership to " +
                              person +
                              "? You will become a member and pending invitations will be revoked.",
                          )
                        }
                      >
                        Transfer ownership
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          submit(
                            { op: "remove", userId: user.id },
                            "Remove " + person + " from this board?",
                          )
                        }
                      >
                        Remove member
                      </Button>
                    </div>
                  </details>
                </>
              ) : (
                <span className="text-sm capitalize">{role.toLowerCase()}</span>
              )}
            </div>
          );
        })}
      </section>
      {data.invitations.length > 0 && (
        <section className="surface p-5">
          <h2 className="mb-3 font-semibold">Pending invitations</h2>
          {data.invitations.map((i) => (
            <div
              key={i.id}
              className="flex flex-wrap items-center gap-3 border-t py-3 text-sm"
            >
              <span className="flex-1 break-all">{i.email}</span>
              <span className="capitalize">{i.role.toLowerCase()}</span>
              <Button
                variant="ghost"
                onClick={() => submit({ op: "revoke", invitationId: i.id })}
              >
                Revoke
              </Button>
            </div>
          ))}
        </section>
      )}
      {can(data.role, "leave") && (
        <Button
          className="justify-self-start"
          variant="ghost"
          onClick={() =>
            submit({ op: "leave" }, "Leave this board and give up access?")
          }
        >
          Leave board
        </Button>
      )}
    </fieldset>
  );
}
