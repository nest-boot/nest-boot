import type { KeyboardEvent } from "react";

// Holding Backspace while erasing text must never delete a filter.
export function isFilterBackspace(event: KeyboardEvent) {
  return (
    event.key === "Backspace" &&
    !event.defaultPrevented &&
    !event.repeat &&
    !event.nativeEvent.isComposing &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
