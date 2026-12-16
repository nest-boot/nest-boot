import { useState } from "react";
import type { FormEvent } from "react";

export function workspaceRequest(workspaceSelector: string) {
  return { headers: { "x-workspace": workspaceSelector } };
}

export function useFormRequest() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: (data: FormData) => Promise<void>,
  ) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setFailed(false);
    try {
      await action(data);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return { pending, failed, submit };
}

export function formValue(data: FormData, key: string): string {
  return String(data.get(key) ?? "");
}
