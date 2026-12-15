import { createFileRoute, useHydrated } from "@tanstack/react-router";
import { Button } from "@web/components/ui/button.js";
import { getTrace } from "@web/functions/trace.js";
import { useState, useTransition } from "react";

export const Route = createFileRoute("/")({
  loader: () => getTrace(),
  component: TracePage,
});

/** @returns A live comparison of SSR and client-triggered server function requests. */
function TracePage() {
  const initial = Route.useLoaderData();
  const hydrated = useHydrated();
  const [latest, setLatest] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-8 px-6 py-12">
      <header>
        <p className="mb-6 font-mono text-xs tracking-widest text-emerald-800">
          NEST BOOT × TANSTACK START
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">Request trace</h1>
        <p className="mt-3 text-pretty text-stone-600">
          The page and the server function call the same Nest service. Send a
          request to see its new ID.
        </p>
      </header>
      <dl className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-5">
        <div className="py-5">
          <dt>Initial render</dt>
          <dd>{initial.requestId}</dd>
        </div>
        <div className="py-5">
          <dt>Latest server function</dt>
          <dd aria-live="polite">
            {failed
              ? "Request failed. Try again."
              : (latest ?? "No request yet")}
          </dd>
        </div>
      </dl>
      <div className="flex items-center gap-6">
        <Button
          size="lg"
          disabled={!hydrated || pending}
          onClick={() => {
            startTransition(async () => {
              try {
                setLatest((await getTrace()).requestId);
                setFailed(false);
              } catch {
                setFailed(true);
              }
            });
          }}
        >
          {pending ? "Sending…" : "Send request"}
        </Button>
        <a className="text-sm underline underline-offset-4" href="/api/trace">
          Open Nest API
        </a>
      </div>
    </main>
  );
}
