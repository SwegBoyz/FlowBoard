"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
// A small authenticated revision read avoids downloading the entire board on
// idle ticks. React refreshes the current route while retaining client state.
export function BoardSync({
  boardId,
  version,
  day,
}: {
  boardId: string;
  version: number;
  day?: string;
}) {
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function check() {
      if (reading || document.visibilityState !== "visible") return;
      reading = true;
      try {
        const response = await fetch(
          "/api/boards/" + encodeURIComponent(boardId) + "/revision",
          { cache: "no-store", signal: controller.signal },
        );
        if (
          response.status === 403 ||
          response.status === 401 ||
          (response.ok &&
            ((await response.json()).version !== version ||
              (day && day !== new Date().toISOString().slice(0, 10))))
        ) {
          if (!controller.signal.aborted) router.refresh();
        }
      } catch {
        /* Retry on the next tick or when connectivity returns. */
      } finally {
        reading = false;
      }
    }
    const timer = window.setInterval(check, 15000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [boardId, version, router, day]);
  return null;
}
