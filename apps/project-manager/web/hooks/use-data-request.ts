import { defer } from "rxjs";
import { isEqual } from "lodash-es";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useStableSearchValue } from "./use-stable-search-value.js";
import type { Observable } from "rxjs";

// Inline request callbacks can change every render. Reload only when their
// inputs change, and let manual retries read the latest committed callback.
export function useDataRequest<Input, Result>(
  inputs: Input,
  request?: (
    inputs: Input,
    signal: AbortSignal,
  ) => Promise<Result> | Observable<Result>,
) {
  const key = useStableSearchValue({ inputs, enabled: !!request });
  const [result, setResult] = useState<{
    key: typeof key;
    data?: Result;
    error?: Error;
  }>();
  const active = useRef<{
    key: typeof key;
    controller: AbortController;
  } | null>(null);
  const latest = useRef({ request, key });
  useLayoutEffect(() => {
    latest.current = { request, key };
  });

  const run = useCallback(async (next: typeof key) => {
    const load = latest.current.request;
    active.current?.controller.abort();
    if (!load) {
      active.current = null;
      return;
    }
    const controller = new AbortController();
    active.current = { key: next, controller };
    setResult(undefined);
    const { signal } = controller;
    // A refresh completes on the first result. Live queries keep publishing
    // until a new key, an explicit reload or unmount aborts this request.
    await new Promise<void>((resolve, reject) => {
      const subscription = defer(() => load(next.inputs, signal)).subscribe({
        next(data) {
          if (!signal.aborted) setResult({ key: next, data });
          resolve();
        },
        error(cause: unknown) {
          if (signal.aborted) return resolve();
          const error =
            cause instanceof Error ? cause : new Error(String(cause));
          setResult({ key: next, error });
          reject(error);
        },
        complete: resolve,
      });
      signal.addEventListener(
        "abort",
        () => {
          subscription.unsubscribe();
          resolve();
        },
        { once: true },
      );
    });
  }, []);

  useEffect(
    () => () => {
      active.current?.controller.abort();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    // A manual refresh may already have started the request for this cursor.
    if (!isEqual(active.current?.key, key))
      void run(key).catch(() => undefined);
  }, [key, run]);

  const current = isEqual(key, result?.key) ? result : undefined;
  return {
    loading: key.enabled && !current,
    data: current?.data,
    error: current?.error,
    reload: () => run(latest.current.key),
    reloadWith: (override: Partial<Input>) => {
      const target = latest.current.key;
      return run({ ...target, inputs: { ...target.inputs, ...override } });
    },
  };
}
