import type { KeyboardEvent } from "react";
export function submitCardForm(e: KeyboardEvent<HTMLFormElement>) {
  if (
    e.key !== "Enter" ||
    !(e.metaKey || e.ctrlKey) ||
    e.shiftKey ||
    e.altKey ||
    e.nativeEvent.isComposing ||
    e.repeat
  )
    return;
  const button = e.currentTarget.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  if (!button || button.disabled) return;
  e.preventDefault();
  e.stopPropagation();
  e.currentTarget.requestSubmit(button);
}
